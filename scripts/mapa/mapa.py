"""Dibuja el mapa antiguo: python3 scripts/mapa/mapa.py  (numpy, scipy y pillow)

Lee datos.py y la tabla de límites de src/logic/map.ts, y escribe en src/client/mapa/:
  trazado.ts   contornos, costas, límites entre continentes, puentes y montañas
  fondo.webp   el mar, con sus líneas alrededor de las costas, y el papel
  sombra.webp  la sombra que oscurece los bordes de cada país, encima de los colores
Corta si en el dibujo se tocan dos países que no limitan.
"""
import json
import pathlib
import subprocess

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.spatial import cKDTree

from datos import CORDILLERAS, COSTAS, PAISES, SIGNOS

REPO = pathlib.Path(__file__).resolve().parents[2]
OUT = REPO / "src/client/mapa"
CELL = 24  # lado de cada signo, en unidades del SVG
PX = 2  # unidades por punto al calcular los contornos
PADX, PADY = 60, 16  # mar de más a los costados, y arriba y abajo
SCALE = 1.25  # puntos por unidad en las imágenes
ROWS, COLS = len(PAISES), len(PAISES[0])
W, H = COLS * CELL, ROWS * CELL
w, h = W // PX, H // PX
C = CELL // PX

COUNTRIES = json.loads(subprocess.check_output(
    ["node", "--input-type=module", "-e", 'const m = await import("./src/logic/map.ts"); console.log(JSON.stringify(m.COUNTRIES))'], cwd=REPO))
IDS = list(COUNTRIES)
assert sorted(SIGNOS.values()) == sorted(IDS)


# ---- Reparto de la tierra -------------------------------------------------
def noise(sigma, seed):
    n = nd.gaussian_filter(np.random.default_rng(seed).standard_normal((h + 80, w + 80)), sigma)[40:-40, 40:-40]
    return n / n.std()


def biggest(mask):
    parts, n = nd.label(mask)
    return parts == 1 + np.argmax(nd.sum(mask, parts, range(1, n + 1))) if n > 1 else mask


def split():
    """Para cada punto, el número de país (desde 1) o 0 si es mar."""
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    # La costa y las fronteras se ondulan en dos escalas.
    coast = [yy + noise(9, 3) * 2.6 + noise(3.2, 4) * 1.5, xx + noise(9, 1) * 2.6 + noise(3.2, 2) * 1.5]
    border = [yy + noise(20, 7) * 4 + noise(6, 8) * 2.2, xx + noise(20, 5) * 4 + noise(6, 6) * 2.2]
    signs = np.array([list(r) for r in PAISES])
    out = np.zeros((h, w), np.int16)
    disk = np.hypot(*np.mgrid[-3:4, -3:4]) < 3.3
    for keys, outline in COSTAS.values():
        im = Image.new("L", (w * 4, h * 4))
        ImageDraw.Draw(im).polygon([(x * C * 4, y * C * 4) for x, y in outline], fill=255)
        soft = nd.gaussian_filter(np.asarray(im.resize((w, h), Image.BOX), float) / 255, 2.2)
        land = biggest(nd.map_coordinates(soft, coast, order=1) > 0.5)
        land = biggest(nd.binary_opening(nd.binary_fill_holes(land), disk))
        # Cada punto es del país más cercano, con la frontera suavizada y ondulada.
        cells = np.stack([np.kron(signs == k, np.ones((C, C))) for k in keys])
        ind = nd.distance_transform_edt(~cells.any(0), return_distances=False, return_indices=True)
        score = [nd.map_coordinates(nd.gaussian_filter(c[ind[0], ind[1]], 5), border, order=1, mode="nearest") for c in cells]
        number = np.array([IDS.index(SIGNOS[k]) + 1 for k in keys])
        out = np.where(land & (out == 0), number[np.argmax(score, 0)], out)
    # Un país es un solo pedazo: los sueltos pasan al vecino.
    for _ in range(3):
        for k in range(1, len(IDS) + 1):
            loose = (out == k) & ~biggest(out == k)
            parts, n = nd.label(loose)
            for part in range(1, n + 1):
                m = parts == part
                around = out[nd.binary_dilation(m) & ~m]
                out[m] = np.bincount(around).argmax()
    return out


LAB = split()


# ---- Contornos: cada frontera se calcula una vez y la usan los dos países --
def simplify(p, eps):
    if len(p) < 3:
        return p
    a, d = p[0], p[-1] - p[0]
    n, q = np.hypot(*d), p - p[0]
    dist = np.abs(d[0] * q[:, 1] - d[1] * q[:, 0]) / n if n > 1e-9 else np.hypot(q[:, 0], q[:, 1])
    i = int(np.argmax(dist))
    return np.vstack([simplify(p[: i + 1], eps)[:-1], simplify(p[i:], eps)]) if dist[i] > eps else np.array([a, p[-1]])


def soften(q, closed):
    if closed:
        r = np.stack([nd.gaussian_filter1d(q[:-1, i], 1.5, mode="wrap") for i in (0, 1)], 1)
        return np.vstack([r, r[:1]])
    pad = lambda v: np.concatenate([2 * v[0] - v[12:0:-1], v, 2 * v[-1] - v[-2:-14:-1]]) if len(v) > 12 else np.pad(v, 12, mode="edge")
    r = np.stack([nd.gaussian_filter1d(pad(q[:, i]), 1.5)[12:-12] for i in (0, 1)], 1)
    r[0], r[-1] = q[0], q[-1]
    return r


def trace():
    p = np.pad(LAB, 1)
    edges = {}

    def add(a, b, s, t):
        e = (a, b, int(s), int(t))
        edges.setdefault(a, []).append(e)
        edges.setdefault(b, []).append(e)

    for y, x in zip(*np.nonzero(p[1:, 1:] != p[:-1, 1:])):
        add((x, y), (x + 1, y), p[y, x + 1], p[y + 1, x + 1])
    for y, x in zip(*np.nonzero(p[1:, 1:] != p[1:, :-1])):
        add((x, y), (x, y + 1), p[y + 1, x], p[y + 1, x + 1])
    junction = lambda q: len(edges[q]) != 2
    used, arcs = set(), []

    def follow(e, q):
        pts, sides = [q], (e[2], e[3])
        while e:
            used.add(e)
            q = e[1] if e[0] == q else e[0]
            pts.append(q)
            e = None if junction(q) else next((o for o in edges[q] if o not in used), None)
        line = np.array(pts, float) * PX + [0, PADY]
        arcs.append(dict(sides=sides, start=pts[0], end=pts[-1], line=simplify(soften(line, pts[0] == pts[-1]), 0.35)))

    every = [e for v in edges.values() for e in v]
    for e in every:
        for q in e[:2]:
            if e not in used and junction(q):
                follow(e, q)
    for e in every:  # islas de un solo país
        if e not in used:
            follow(e, e[0])
    return arcs


def path(pts, move=True):
    return "".join(("M" if i == 0 and move else "L") + f"{x:.1f} {y:.1f}".replace(".0", "") for i, (x, y) in enumerate(pts))


def outline(k, arcs):
    mine, d = [a for a in arcs if k in a["sides"]], ""
    while mine:
        first = mine.pop(0)
        d, end = d + path(first["line"]), first["end"]
        while end != first["start"]:
            a = mine.pop(next(j for j, a in enumerate(mine) if end in (a["start"], a["end"])))
            forward = a["start"] == end
            d += path(a["line"] if forward else a["line"][::-1], False)
            end = a["end"] if forward else a["start"]
        d += "Z"
    return d


def center(k):
    """Dónde entran mejor la ficha y el nombre, que va debajo."""
    m = LAB == k
    ys, xs = np.nonzero(m)
    half = max(17, len(COUNTRIES[IDS[k - 1]]["name"]) * 3.6) / PX
    room = nd.uniform_filter(m.astype(float), size=(46 // PX, int(2 * half)), mode="constant")
    inner = nd.distance_transform_edt(np.pad(m, 1))[1:-1, 1:-1]
    yy, xx = np.mgrid[0:h, 0:w]
    y, x = np.unravel_index(np.where(m, room * 60 + np.minimum(inner, 12) - np.hypot(xx - xs.mean(), yy - ys.mean()) * 0.12, -1e9).argmax(), m.shape)
    return [int(x) * PX, int(y) * PX + PADY - 2]


def bridges(touching):
    """Los limítrofes que no se tocan, unidos de costa a costa por donde menos tierra se pisa."""
    rim = {}
    sea = nd.binary_dilation(LAB == 0)
    for k, i in enumerate(IDS, 1):
        y, x = np.nonzero((LAB == k) & sea)
        rim[i] = np.c_[x, y]
    out = []
    for a in IDS:
        for b in COUNTRIES[a]["borders"]:
            if a > b or f"{a}-{b}" in touching:
                continue
            dist, j = cKDTree(rim[b]).query(rim[a])
            best = (1e9, None, None)
            for q in np.argsort(dist)[:800:4]:
                p1, p2 = rim[a][q], rim[b][j[q]]
                s = (p1 + (p2 - p1) * np.linspace(0.03, 0.97, 30)[:, None]).round().astype(int)
                cost = dist[q] + 15 * (LAB[s[:, 1], s[:, 0]] > 0).sum()
                if cost < best[0]:
                    best = (cost, p1, p2)
            out.append(dict(id=f"{a}-{b}", **{"from": [int(best[1][0]) * PX, int(best[1][1]) * PX + PADY]}, to=[int(best[2][0]) * PX, int(best[2][1]) * PX + PADY]))
    return out


# ---- Imágenes ---------------------------------------------------------------
IW, IH = int((W + 2 * PADX) * SCALE), int((H + 2 * PADY) * SCALE)
Y, X = np.mgrid[0:IH, 0:IW].astype(np.float32)
ux, uy = X / SCALE - PADX, Y / SCALE - PADY


def fbm(seed, base, octaves=5, gain=0.55):
    rng, out = np.random.default_rng(seed), np.zeros((IH, IW), np.float32)
    for i in range(octaves):
        s = base / 2**i
        n = rng.standard_normal((int(IH / s) + 4, int(IW / s) + 4)).astype(np.float32)
        out += gain**i * nd.map_coordinates(n, [Y / s + 1, X / s + 1], order=3, output=np.float32)
    return out / out.std()


def flat(color):
    return np.broadcast_to(np.array([int(color[i : i + 2], 16) for i in (1, 3, 5)], np.float32), (IH, IW, 3))


def mix(a, b, t):
    t = np.clip(t, 0, 1)[..., None]
    return a * (1 - t) + b * t


def mountains(centers):
    wx, wy = ux + fbm(31, 60, 3) * 7, uy + fbm(32, 60, 3) * 7
    height = np.zeros((IH, IW), np.float32)
    for a, line, width in CORDILLERAS:
        d = np.full((IH, IW), 1e9, np.float32)
        for (x1, y1), (x2, y2) in zip(line, line[1:]):
            t = np.clip(((wx - x1) * (x2 - x1) + (wy - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2), 0, 1)
            d = np.minimum(d, np.hypot(wx - x1 - t * (x2 - x1), wy - y1 - t * (y2 - y1)))
        height = np.maximum(height, a * np.exp(-((d / width) ** 2)))
    spots = np.argwhere((height > 0.42) & (INLAND > 13))
    np.random.default_rng(9).shuffle(spots)
    centers, out = np.array(centers), []
    for y, x in spots[:60000]:
        u, v = x / SCALE - PADX, y / SCALE
        # Lejos de las fichas y los nombres, y sin encimarse.
        if ((abs(centers[:, 0] - u) < 32) & (v - centers[:, 1] > -26) & (v - centers[:, 1] < 40)).any():
            continue
        if any(abs(u - a) < 13 and abs(v - b) < 9 for a, b in out):
            continue
        out.append((u, v))
    out.sort(key=lambda p: p[1])
    return "".join(f"M{x-7:.0f} {y+4:.0f}l6 -10l2.5 3l5.5 7M{x-1:.0f} {y-6:.0f}l1 7M{x+1.5:.0f} {y-3:.0f}l1.5 5" for x, y in out)


big = nd.map_coordinates(LAB, [uy / PX - 0.5, ux / PX - 0.5], order=0, mode="constant")
SOFT = nd.gaussian_filter(nd.map_coordinates((LAB > 0).astype(np.float32), [uy / PX - 0.5, ux / PX - 0.5], order=1, mode="constant"), 1.2)
LAND = SOFT > 0.5
INLAND = nd.distance_transform_edt(LAND) / SCALE


def pictures():
    offshore = nd.distance_transform_edt(~LAND) / SCALE
    change = np.zeros((IH, IW), bool)
    change[1:] |= big[1:] != big[:-1]
    change[:, 1:] |= big[:, 1:] != big[:, :-1]
    frontier = nd.distance_transform_edt(~change) / SCALE
    grain, wash, stain = fbm(51, 3, 2), fbm(52, 130), fbm(53, 45)

    paper = mix(flat("#eedfb8"), flat("#d9bf8a"), 0.35 + 0.3 * wash + 0.15 * stain)
    edge = np.minimum(np.minimum(X, IW - X), np.minimum(Y, IH - Y)) / SCALE
    paper = mix(paper, flat("#a67c45"), np.exp(-edge / 38) * 0.6) * (1 + grain * 0.022)[..., None]
    sea = mix(paper, flat("#9dbab0"), 0.42 + 0.1 * wash)
    lines = np.zeros((IH, IW), np.float32)
    for d, a in [(5, 0.6), (10, 0.48), (16, 0.38), (23, 0.28), (31, 0.2), (40, 0.13)]:
        lines = np.maximum(lines, a * np.exp(-(((offshore - d) / 0.75) ** 2)))
    sea = mix(sea, flat("#4a3a26"), lines * ~LAND)
    Image.fromarray(np.clip(sea, 0, 255).astype(np.uint8)).save(OUT / "fondo.webp", quality=80, method=6)

    dark = 0.03 + 0.25 * np.exp(-frontier / 5) - 0.04 * stain - 0.02 * grain
    alpha = np.clip(dark, 0, 0.6) * np.clip((SOFT - 0.5) * 3 + 0.5, 0, 1)
    shade = np.dstack([np.zeros((IH, IW, 3), np.uint8) + np.array([43, 28, 14], np.uint8), (alpha * 255).astype(np.uint8)])
    Image.fromarray(shade).save(OUT / "sombra.webp", quality=60, alpha_quality=70, method=6)


def main():
    arcs = trace()
    pair = lambda a: "-".join(sorted(IDS[s - 1] for s in a["sides"]))
    touching = sorted({pair(a) for a in arcs if all(a["sides"])})
    wrong = [p for p in touching if p.split("-")[1] not in COUNTRIES[p.split("-")[0]]["borders"]]
    assert not wrong, f"se tocan y no limitan: {wrong}"
    cont = lambda s: COUNTRIES[IDS[s - 1]]["continent"] if s else None
    shapes = {}
    for k, i in enumerate(IDS, 1):
        ys, xs = np.nonzero(LAB == k)
        box = [xs.min() * PX, ys.min() * PX + PADY, (np.ptp(xs) + 1) * PX, (np.ptp(ys) + 1) * PX]
        shapes[i] = dict(d=outline(k, arcs), center=center(k), box=[int(v) for v in box])
    inner, coasts, limits = "", {}, {}
    for a in arcs:
        s, t = map(cont, a["sides"])
        if s == t:
            inner += path(a["line"])
        elif s and t:
            key = tuple(sorted((s, t)))
            limits[key] = limits.get(key, "") + path(a["line"])
        else:
            coasts[s or t] = coasts.get(s or t, "") + path(a["line"])
    OUT.mkdir(exist_ok=True)
    pictures()
    js = lambda v: json.dumps(v, ensure_ascii=False)
    (OUT / "trazado.ts").write_text(f"""// Lo escribe scripts/mapa/mapa.py: no se edita a mano.
import type {{ ContinentId }} from "../../logic/map.ts";
import type {{ Bridge, Shape }} from "../map.ts";

export const WIDTH = {W};
export const HEIGHT = {H + 2 * PADY};
/** Mar de más a los costados: ahí van los carteles de los saltos. */
export const PAD = {PADX};
export const SHAPES: Record<string, Shape> = {{
""" + "".join(f"  {i}: {js(s)},\n" for i, s in shapes.items()) + f"""}};
/** Pares de países que se tocan en el dibujo. */
export const TOUCHING: ReadonlySet<string> = new Set({js(touching)});
/** Limítrofes separados por el mar, de costa a costa. */
export const BRIDGES: Bridge[] = {js(bridges(set(touching)))};
/** Fronteras entre países del mismo continente. */
export const FRONTIERS = {js(inner)};
/** Costas de cada continente. */
export const COASTS: {{ continent: ContinentId; d: string }}[] = {js([dict(continent=c, d=d) for c, d in coasts.items()])};
/** Límites por tierra entre dos continentes. */
export const LAND_LIMITS: {{ between: [ContinentId, ContinentId]; d: string }}[] = {js([dict(between=list(c), d=d) for c, d in limits.items()])};
export const MOUNTAINS = {js(mountains([s["center"] for s in shapes.values()]))};
""")
    print(len(IDS), "países,", len(touching), "fronteras")


main()
