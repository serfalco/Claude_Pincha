"""Pases en X: arma solo el tuit y la placa a partir de un pase ya verificado.

Lee /api/pases de golgolgol.com.ar (posteo leído y periodista de la lista de
confiables). No espera a la prensa (Tres, 26/12/2026): si todavía no lo confirmó, abre con "Según @". El dato sale sin chistes:
los tuits con remate los escribe y aprueba una persona, y van por AGENDA en gol_x.py.

Para pausarlo: ACTIVO en False.
Prueba con un archivo local:  DRY_RUN=1 python3 pases.py --datos pases.json --salida /tmp/placas
"""
import argparse
import json
import os
import re
import tempfile
import unicodedata
import urllib.parse
import urllib.request
from datetime import datetime, time, timedelta, timezone

from buffer_x import ahora_ar, largo_x, marcar, publicar, ya_hecho

ACTIVO = True
MAX_POR_DIA = 2
HASHTAGS = "\n\n#MercadoDePases"
# Pases que ya salieron con texto propio (AGENDA) y con qué estado: no se repiten salvo que después se concreten.
A_MANO = {
    "fernando-martinez--argentinos-juniors": "HECHO", "francisco-alvarez--boca-juniors": "AVANZADO",
    "alexis-cuello--racing-club": "RUMOR", "agustin-marchesin--estudiantes-la-plata": "AVANZADO",
    "maximiliano-zalazar--atletico-tucuman": "AVANZADO", "renzo-giampaoli--platense": "HECHO",
    "joaquin-ruiz--godoy-cruz": "HECHO",
}
DESDE, HASTA = time(10, 0), time(22, 0)
FRESCO = timedelta(hours=12)
ORDEN = ["boca-juniors", "river-plate", "racing-club", "independiente", "san-lorenzo",
         "estudiantes-la-plata", "velez-sarsfield", "rosario-central", "newells-old-boys",
         "talleres", "atletico-tucuman"]
CARAS = {"HECHO": "ganamos", "AVANZADO": "proximo", "RUMOR": "humo"}
USUARIO_X = re.compile(r"^@[A-Za-z0-9_]{1,15}$")


def valido(p):
    """Solo se publica un pase con todos los datos: ante la duda, no sale."""
    destino, origen = p.get("destino") or {}, p.get("origen") or {}
    if p.get("tipo", "pase") != "pase":  # renovaciones y salidas sin destino: no hay plantilla, van a mano
        return False
    return bool(p.get("id") and len((p.get("jugador") or "").split()) >= 2 and destino.get("nombre")
                and (destino.get("id") or (origen.get("id") and origen.get("nombre")))
                and p.get("estado") in CARAS and USUARIO_X.match(p.get("periodista") or "")
                and momento(p))


def momento(p):
    try:
        m = datetime.fromisoformat(str(p.get("at")).replace("Z", "+00:00"))
        return m if m.tzinfo else None
    except ValueError:
        return None


def apellido(p):
    return p.get("apellido") or p["jugador"].split(" ", 1)[1]


def armar(p):
    """Devuelve (texto del tuit, argumentos de la placa)."""
    origen, destino, estado, quien = p.get("origen") or {}, p["destino"], p["estado"], p["periodista"]
    jugador, corto = p["jugador"], apellido(p)
    llega = bool(destino.get("id"))
    club = destino["id"] if llega else origen["id"]
    de = "" if not origen.get("nombre") else f"Quedó libre de {origen['nombre']}." if p.get("libre") else f"Viene de {origen['nombre']}."
    if not llega:
        de = f"Deja {origen['nombre']}."

    if estado == "HECHO":
        texto = f"Hay acuerdo: {jugador} va a jugar en {destino['nombre']}. {de}"
        renglones = [(corto, False), ("va a", False), (f"{destino['nombre']}.", True)]
    elif estado == "AVANZADO":
        texto = f"{jugador} está cerca de {destino['nombre']}. {de} Todavía falta la firma."
        renglones = [(f"{corto},", False), ("cerca de", False), (f"{destino['nombre']}.", True)]
    else:
        texto = f"{destino['nombre']} tiene en la mira a {jugador}. {de} Por ahora es un rumor."
        renglones = [(destino["nombre"], llega), ("mira a", False), (f"{corto}.", not llega)]
    texto = " ".join(texto.split())  # sin origen queda un espacio de más
    if p.get("prensa"):
        texto, bajada = f"{texto} Lo contó {quien}.", f"Lo contó {quien}"
    else:  # solo lo dice el periodista: que se lea antes que el dato
        texto, bajada = f"Según {quien}, {texto[0].lower() + texto[1:] if estado == 'HECHO' else texto}", f"Según {quien}"
    cara = CARAS[estado] if llega else "empatamos"
    return texto + HASHTAGS, {"renglones": renglones, "bajada": bajada, "club": club, "cara": cara}


def plano(t):
    return "".join(c for c in unicodedata.normalize("NFD", t.lower()) if not unicodedata.combining(c))


def sigue_en_pie(p):
    """Relee el posteo justo antes de citarlo: tiene que existir, ser de esa cuenta y nombrar al jugador."""
    try:
        url = "https://publish.x.com/oembed?omit_script=1&url=" + urllib.parse.quote(p["link"], safe="")
        with urllib.request.urlopen(url, timeout=20) as resp:
            d = json.load(resp)
    except Exception as e:
        print(f"No se pudo releer el posteo de {p['jugador']}: {e}")
        return False
    autor = d.get("author_url", "").rstrip("/").split("/")[-1]
    return (autor.lower() == p["periodista"][1:].lower()
            and plano(p["jugador"].split()[-1]) in plano(d.get("html", "")))


def prioridad(p):
    clubes = [c.get("id") for c in (p["destino"], p.get("origen") or {})]
    return (min(ORDEN.index(c) if c in ORDEN else len(ORDEN) for c in clubes),
            list(CARAS).index(p["estado"]))


def elegir(pases, ahora, hechos=ya_hecho, cupo=MAX_POR_DIA):
    """Los pases que toca publicar: frescos, sin repetir jugador salvo que se concrete."""
    elegidos = []
    for p in sorted((p for p in pases if valido(p)), key=prioridad):
        if ahora - momento(p) > FRESCO or hechos(f"gol-pase-{p['id']}-HECHO") or A_MANO.get(p["id"]) == "HECHO":
            continue
        ya = p["id"] in A_MANO or any(hechos(f"gol-pase-{p['id']}-{e}") for e in CARAS)
        if ya and p["estado"] != "HECHO":
            continue
        if largo_x(armar(p)[0]) <= 280 and len(elegidos) < cupo:
            elegidos.append(p)
    return elegidos


def prendido():
    return ACTIVO or bool(os.environ.get("DRY_RUN"))


def correr(canal, pases):
    if not DESDE <= ahora_ar().time() <= HASTA:
        return
    from placa import dibujar  # Pillow solo hace falta si hay algo para publicar
    hoy = ahora_ar().date()
    lugares = [f"gol-pases-{hoy}-{n}" for n in range(MAX_POR_DIA) if not ya_hecho(f"gol-pases-{hoy}-{n}")]
    # Uno por corrida: así no salen los tres pegados.
    for p in elegir(pases, datetime.now(timezone.utc), cupo=len(lugares)):
        if not sigue_en_pie(p):
            continue
        texto, partes = armar(p)
        ruta = os.path.join(tempfile.mkdtemp(), "pase.png")
        dibujar(ruta, **partes)
        if publicar(canal, texto, imagen=ruta):
            marcar(f"gol-pase-{p['id']}-{p['estado']}")
            marcar(lugares[0])
        break


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--datos", required=True)
    a.add_argument("--salida", required=True)
    args = a.parse_args()
    from placa import dibujar
    os.makedirs(args.salida, exist_ok=True)
    for p in json.load(open(args.datos, encoding="utf-8"))["items"]:
        if not valido(p):
            print("Descartado:", p.get("jugador"))
            continue
        texto, partes = armar(p)
        dibujar(os.path.join(args.salida, f"{p['id']}.png"), **partes)
        print(f"[{largo_x(texto)}] {texto}")
