"""GOL GOL GOL -> X (la cuenta que antes era @ElPinchaHoy, mismo canal de Buffer).

- Todos los dias a las 9:00 ART: tres titulares del dia, de clubes distintos (primero los grandes),
  + link a golgolgol.com.ar. Sale solo si hay titulares de las ultimas 24 h.
- Cada partido de Primera terminado (ultimas 30 h): "Final: A 2-1 B", al momento.
- Dia con partidos: "Hoy se juega" a las 9:00 con los horarios.

Lee la API publica de golgolgol.com.ar (/api/headlines y /api/fixtures). Uso:
  python3 gol_x.py
"""
import json
import urllib.request
from datetime import datetime, time, timedelta, timezone

from buffer_x import AR, ahora_ar, ajustar, largo_x, marcar, publicar, ya_hecho

CANAL = "6af9e06aece6dfde5fd48ed5"  # el canal de X en Buffer (ex @ElPinchaHoy, ahora GOL GOL GOL)
# Prendido el 22/12/2026 (la cuenta ya se llama GOL GOL GOL). Para pausar, poner False.
ACTIVO = True
SITIO = "https://golgolgol.com.ar"
HASHTAGS = "#FútbolArgentino #LigaProfesional"
HORA = time(9, 0)
HORA_CAMPANA = time(18, 0)
CAMPANA = {  # un tuit por día a las 18 ART hasta el lanzamiento (aprobado por Tres 22/12/2026)
    '2026-12-23': "Elegís tu club y todo GOL GOL GOL se pone tu camiseta: colores, escudo, tu equipo primero en cada tabla.\nNo es un sitio de fútbol. Es TU sitio de fútbol. 🏟️\nhttps://golgolgol.com.ar\n#FútbolArgentino",
    '2026-12-24': "Feliz Nochebuena, hinchas. 🎄\nQue el brindis sea por el ascenso, la copa o no irse al descenso, según toque. Nos vemos el 24/1 con el Apertura 2027.\n#FútbolArgentino",
    '2026-12-25': "¿Cuándo juega tu equipo? ¿Contra quién viene? ¿Cómo le fue la última vez?\nFixture del Apertura 2027, historial y formaciones, todo a partir de tu club.\nhttps://golgolgol.com.ar\n#LigaProfesional",
    '2026-12-26': "Goles, rojas y resultado de tu equipo en el celu, aunque no tengas la web abierta. 🔔\nGratis, sin app, sin registrarte.\nhttps://golgolgol.com.ar\n#FútbolArgentino",
    '2026-12-27': "Promedios, tabla anual, zona de copas y de descenso.\nY siempre con una pregunta arriba: ¿dónde está tu equipo? 📊\nhttps://golgolgol.com.ar\n#LigaProfesional",
    '2026-12-28': "Las noticias de tu club, de medios que conocés, sin cebo y sin links que te llevan a otro lado.\nLo que pasa, contado corto. 📰\nhttps://golgolgol.com.ar\n#FútbolArgentino",
    '2026-12-29': "En GOL GOL GOL no hay apuestas, ni publicidad de casas de apuestas. Nunca.\nEl fútbol se juega en la cancha. ⚽\nhttps://golgolgol.com.ar\n#FútbolArgentino",
    '2026-12-30': "La tribuna de los hinchas: hablá de tu club con hinchas de todo el país. 🗣️\nCon códigos: se discute de fútbol, nunca de personas.\nhttps://golgolgol.com.ar/tribuna/\n#FútbolArgentino",
    '2026-12-31': "Último día del año. Mañana salimos a la cancha. 🔥\nSeguinos y enterate de todo lo de tu club en 2027.\n#FútbolArgentino",
    '2027-01-01': "Arrancó 2027 y salimos a la cancha. ⚽\nGOL GOL GOL: el fútbol argentino a partir de tu club. En vivo, tablas, formaciones, historial y avisos al celu, todo con tus colores.\nElegí tu equipo 👉 https://golgolgol.com.ar\nSeguinos. ¡Siempre gol!\n#FútbolArgentino #LigaProfesional",
}
MAX_FINALES = 8  # por corrida; el plan gratis de Buffer guarda hasta 10 en cola
GRANDES = ["boca-juniors", "river-plate", "racing-club", "independiente", "san-lorenzo",
           "estudiantes-la-plata", "velez-sarsfield", "rosario-central", "newells-old-boys",
           "talleres", "belgrano", "huracan", "atletico-tucuman"]


def api(ruta):
    pedido = urllib.request.Request(SITIO + ruta, headers={"User-Agent": "gol-redes/1.0"})
    try:
        with urllib.request.urlopen(pedido, timeout=30) as r:
            return json.load(r)
    except Exception as e:
        print(f"::warning::No pude leer {ruta}: {e}")
        return {}


def utm(campana):
    return f"{SITIO}/?utm_source=x&utm_medium=social&utm_campaign={campana}"


def fecha(iso):
    try:
        return datetime.fromisoformat(str(iso).replace("Z", "+00:00"))
    except ValueError:
        return None


def orden_club(club):
    return GRANDES.index(club) if club in GRANDES else len(GRANDES)


def post_titulares(headlines, hoy):
    ahora = datetime.now(timezone.utc)
    vistos, items = set(), []
    notas = [n for n in headlines.get("items") or []
             if n.get("club") and (n.get("hook") or n.get("title")) and fecha(n.get("at"))
             and ahora - fecha(n["at"]) <= timedelta(hours=24)]
    notas.sort(key=lambda n: (orden_club(n["club"]), n["at"]), reverse=False)
    for n in notas:
        if n["club"] in vistos:
            continue
        vistos.add(n["club"])
        items.append("• " + (n.get("hook") or n["title"]).strip())
        if len(items) == 3:
            break
    if not items:
        return None
    cabeza = "☀️ Buen día. Lo que pasa hoy en el fútbol argentino:"
    pie = f"Todo, a partir de tu club 👉 {utm('dia-' + hoy.isoformat())}\n{HASHTAGS}"
    return ajustar(cabeza, items, pie)


def post_hoy_se_juega(fixtures, hoy):
    partidos = []
    for m in fixtures.get("upcoming") or []:
        k = fecha(m.get("kickoff_utc"))
        if k and k.astimezone(AR).date() == hoy:
            hora = k.astimezone(AR).strftime("%H:%M") if m.get("kickoff_confirmed", True) else "a conf."
            partidos.append(f"🕐 {hora} · {m['home']['name']} vs {m['away']['name']}")
    if not partidos:
        return None
    pie = f"En vivo, con tu club primero 👉 {utm('vivo-' + hoy.isoformat())}\n{HASHTAGS}"
    return ajustar("⚽ Hoy se juega", partidos, pie)


def post_final(m):
    penales = next((e for e in m.get("events") or [] if isinstance(e, str) and e.startswith("Penales")), "")
    cabeza = f"🏁 Final: {m['home']['name']} {m['score']['home']}-{m['score']['away']} {m['away']['name']}"
    datos = [x for x in (penales, m.get("competition")) if x]
    pie = f"El partido completo 👉 {SITIO}/partido/?id={m['id']}\n{HASHTAGS}"
    return ajustar(cabeza, datos, pie)


def main():
    if not ACTIVO:
        print("GOL GOL GOL en X todavía apagado (ACTIVO = False): no se publica nada.")
        return
    hoy = ahora_ar().date()
    fixtures = api("/api/fixtures")

    if ahora_ar().time() < time(12, 0):  # los posts de la mañana no salen tarde
        cuando = datetime.combine(hoy, HORA, tzinfo=AR)
        for clave, texto in ((f"gol-titulares-{hoy}", lambda: post_titulares(api("/api/headlines"), hoy)),
                             (f"gol-hoy-{hoy}", lambda: post_hoy_se_juega(fixtures, hoy))):
            if ya_hecho(clave):
                print(f"{clave}: ya programado.")
                continue
            t = texto()
            if t and publicar(CANAL, t, cuando):
                marcar(clave)

    texto = CAMPANA.get(hoy.isoformat())
    clave = f"gol-campana-{hoy}"
    if texto and not ya_hecho(clave) and ahora_ar().time() < time(22, 0):
        if publicar(CANAL, texto, datetime.combine(hoy, HORA_CAMPANA, tzinfo=AR)):
            marcar(clave)

    ahora = datetime.now(timezone.utc)
    hechos = 0
    for m in fixtures.get("recent") or []:
        k = fecha(m.get("kickoff_utc"))
        if (m.get("status") != "finished" or not k or ahora - k > timedelta(hours=30)
                or not isinstance((m.get("score") or {}).get("home"), int)):
            continue
        clave = f"gol-final-{m['id']}"
        if ya_hecho(clave) or hechos >= MAX_FINALES:
            continue
        if publicar(CANAL, post_final(m)):
            marcar(clave)
            hechos += 1


if __name__ == "__main__":
    main()
