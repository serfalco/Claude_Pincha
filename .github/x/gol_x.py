"""GOL GOL GOL -> X (la cuenta que antes era @ElPinchaHoy, mismo canal de Buffer).

- Pases del dia: hasta dos, armados por pases.py.
- AGENDA: tuits con día, hora e imagen propia.
- Cada partido de Primera terminado (ultimas 30 h): "Final: A 2-1 B", al momento.
- Dia con partidos: "Hoy se juega" a las 9:00 con los horarios.

Lee la API publica de golgolgol.com.ar (/api/pases y /api/fixtures). Uso:
  python3 gol_x.py
"""
import json
import urllib.request
from datetime import datetime, time, timedelta, timezone

import pases
from buffer_x import AR, ahora_ar, ajustar, borrar, cola, desmarcar, largo_x, marcar, publicar, ya_hecho

CANAL = "6af9e06aece6dfde5fd48ed5"  # el canal de X en Buffer (ex @ElPinchaHoy, ahora GOL GOL GOL)
# Prendido el 22/12/2026 (la cuenta ya se llama GOL GOL GOL). Para pausar, poner False.
ACTIVO = True
SITIO = "https://golgolgol.com.ar"
HASHTAGS = "#FútbolArgentino #LigaProfesional"
HORA = time(9, 0)
HORA_CAMPANA = time(18, 0)
CAMPANA = {  # un tuit por día a las 18 ART (aprobado por Tres 22/12/2026); desde el 27/12 sigue AGENDA
    '2026-12-23': "Elegís tu club y todo GOL GOL GOL se pone tu camiseta: colores, escudo, tu equipo primero en cada tabla.\nNo es un sitio de fútbol. Es TU sitio de fútbol. 🏟️\nhttps://golgolgol.com.ar\n#FútbolArgentino",
    '2026-12-24': "Feliz Nochebuena, hinchas. 🎄\nQue el brindis sea por el ascenso, la copa o no irse al descenso, según toque. Nos vemos el 24/1 con el Apertura 2027.\n#FútbolArgentino",
    '2026-12-25': "¿Cuándo juega tu equipo? ¿Contra quién viene? ¿Cómo le fue la última vez?\nFixture del Apertura 2027, historial y formaciones, todo a partir de tu club.\nhttps://golgolgol.com.ar\n#LigaProfesional",
    '2026-12-26': "Goles, rojas y resultado de tu equipo en el celu, aunque no tengas la web abierta. 🔔\nGratis, sin app, sin registrarte.\nhttps://golgolgol.com.ar\n#FútbolArgentino",
}
# Tuits con día, hora e imagen propia, solo los aprobados por Tres.
# (fecha y hora ART, texto, imagen en .github/x/img o None)
AGENDA = [
    ("2026-12-26 21:00", "En 2026 el fútbol argentino repartió siete títulos. Parecían muchos, así que en 2027 van a ser ocho. "
     "Escribimos sobre eso: https://golgolgol.com.ar/columna/futbol-argentino-devaluado/", "2026-12-26-titulos.png"),
    ("2026-12-27 10:00", "Boca le dijo que no al Steaua y Maxi Zalazar cerró de palabra en Atlético Tucumán: préstamo por un año, "
     "con opción de compra. En Rumania ya le estaban buscando abrigo. Lo contó @CLMerlo.", "2026-12-27-zalazar.png"),
    ("2026-12-27 13:00", "A los árbitros no los sortean: los eligen a dedo. Pedimos algo simple: sorteo a la vista de todos, "
     "y que se vea y se escuche cada revisión del VAR. El que no tiene nada que esconder, abre la puerta.",
     "2026-12-27-arbitros.png"),
    # 5 placas con datos (OK de Tres 27/12/2026); a la misma hora salen en Instagram y Facebook desde el sitio.
    ("2026-12-28 12:00", "Boca abrió la puerta y ya salen cuatro. ¿A cuál te hubieras quedado? "
     "Lo contaron @CLMerlo y @urieliugt.\n\nhttps://golgolgol.com.ar/mercado/\n#Boca #MercadoDePases", "2026-12-28-pases-boca.png"),
    ("2026-12-29 19:00", "Los números de los clásicos desde 2000, solo partidos oficiales. ¿Cuál te duele más?\n\n"
     "https://golgolgol.com.ar/clubes/\n#Boca #River", "2026-12-29-clasicos.png"),
    ("2026-12-30 19:00", "Todavía no rodó la pelota y ya hay cinco haciendo cuentas. ¿Quién zafa en 2027?\n\n"
     "https://golgolgol.com.ar/promedios/\n#LigaProfesional", "2026-12-30-promedios.png"),
    ("2026-12-31 18:00", "Que en 2027 tu club te haga sufrir un poco menos. Feliz año, hinchas.", None),
    ("2027-01-02 19:00", "Tranqui, hincha o enfermo: elegís cuánto te avisamos al celu cuando juega tu club. "
     "Con la mano en el corazón, ¿cuál sos?\n\nhttps://golgolgol.com.ar/alertas/\n#FutbolArgentino", "2027-01-02-que-hincha.png"),
    ("2027-01-04 19:00", "Elegís tu club y el sitio se pone tu camiseta. Están los 30 de Primera. ¿Vos de quién sos?\n\n"
     "https://golgolgol.com.ar/clubes/\n#LigaProfesional #FutbolArgentino", "2027-01-04-tu-club.png"),
    # Semana del 28/12 al 3/1: cada uno se entiende solo, aunque no conteste nadie (Tres 28/12/2026).
    ("2026-12-28 16:00", "Argentinos presentó a Fernando Martínez, que firmó hasta diciembre de 2028. Va a poder jugar cuando el club levante las inhibiciones. Es estrenar el auto y que la nafta venga en cuotas. Lo contó @GerGarciaGrova.\n\n#MercadoDePases", "2026-12-28-argentinos.png"),
    ("2026-12-28 18:30", "River decidió no negociar por Francisco Álvarez y Boca lo tiene avanzado. Es un superclásico de diciembre: sin pelota, sin VAR y con los dos diciendo que ganaron. Lo contó @RenzoMPantich.\n\n#Boca #River", "2026-12-28-alvarez.png"),
    ("2026-12-28 21:30", "Alexis Cuello hizo las inferiores en Racing y no tuvo su lugar en Primera. Ahora Racing prepara una oferta para comprárselo a San Lorenzo. Es donar el sillón y después ir a comprarlo a la feria. Lo contó @CLMerlo.\n\n#MercadoDePases", "2026-12-28-cuello.png"),
    ("2026-12-29 10:00", "¿Quién llega, quién se va y quién está \"a detalles\" desde octubre? Noticias todos los días, con las de tu club primero, la fuente al pie y sin títulos tramposos.\n\nhttps://golgolgol.com.ar/clubes/\n#FutbolArgentino", "2026-12-29-noticias.png"),
    ("2026-12-29 13:00", "Boca y River ya tienen cuatro superclásicos confirmados en 2027, y dos son finales: la Supercopa Argentina y la Supercopa Internacional. Vayan pidiendo turno con el cardiólogo.\n\n#Boca #River", "2026-12-29-finales.png"),
    ("2026-12-29 16:30", "El hincha en diciembre: \"Este año no me ilusiono con nadie\".\n\nEl mismo hincha, veinte minutos después: viendo un video de 11 minutos de un 9 que juega en la segunda de Ecuador.\n\n#MercadoDePases", None),
    ("2026-12-30 10:00", "Diccionario del mercado de pases:\n\n\"Está a detalles\": falta la plata.\n\"Gusta mucho\": lo ofreció el representante.\n\"Se evalúa su situación\": que se busque club.\n\"Es una apuesta\": no lo conoce nadie.\n\n#MercadoDePases", None),
    ("2026-12-30 13:00", "El VAR revisa los partidos desde Ezeiza. A veces parece que los mira con la tele del vecino. Que se escuche el audio en vivo y nos ahorramos la mitad de las discusiones.\n\n#LigaProfesional", "2026-12-30-var.png"),
    ("2026-12-30 16:30", "Hay dos clases de hincha: el que quiere salir campeón y el que quiere que se vaya a la B el de enfrente. El segundo duerme mejor, porque necesita mucho menos.\n\n#FutbolArgentino", None),
    ("2026-12-31 11:00", "Los equipos argentinos ganaron nueve títulos en 2026 y se los repartieron entre seis clubes. Los otros 24 de Primera brindamos igual, que para eso tenemos experiencia.\n\n#FutbolArgentino", "2026-12-31-nueve.png"),
    ("2026-12-31 14:30", "Boca ganó la Sudamericana, la Copa Argentina, la tabla anual y los dos superclásicos. River ganó el Clausura y el Trofeo de Campeones. Los dos van a decir que el mejor 2026 fue el suyo, y los dos van a gritar.\n\n#Boca #River", "2026-12-31-mejor.png"),
    ("2027-01-01 13:00", "Hoy tu equipo está puntero, invicto y con la valla en cero. Los otros 29 también, pero no lo arruinemos. Dura hasta el 24.\n\n#LigaProfesional", "2027-01-01-punteros.png"),
    ("2027-01-01 19:00", "Propósitos del hincha para 2027:\n\n1. No discutir de fútbol con desconocidos.\n2. No mirar la tabla de promedios antes de dormir.\n3. No decir \"este año sí\".\n\nSe cumplen hasta el 24 de enero.\n\n#FutbolArgentino", None),
    ("2027-01-02 11:00", "En 2025 la Liga le dio un título a Central en una oficina. No hubo final: se la entregaron ahí mismo y la copa viajó en combi. En cualquier otro país es un trámite. Acá es una estrella.\n\n#LigaProfesional", "2027-01-02-combi.png"),
    ("2027-01-02 15:00", "Las cinco etapas de un refuerzo:\n\n1. ¿Quién es?\n2. Vi un video y es un crack.\n3. Es un crack.\n4. Hay que darle tiempo.\n5. Yo siempre dije que no.\n\n#MercadoDePases", None),
    ("2027-01-03 11:00", "Faltan 21 días para volver a sufrir. En la primera fecha del Apertura hay Estudiantes-Boca, River-Gimnasia y Racing-Godoy Cruz. ¿Contra quién debuta el tuyo?\n\nhttps://golgolgol.com.ar/fecha/\n#LigaProfesional", "2027-01-03-faltan.png"),
    ("2027-01-03 15:00", "Títulos que tiene un hincha argentino sin haber estudiado: medicina, cuando se lesiona el 9; derecho, cuando hay una sanción; economía, cuando venden a un pibe. Y arbitraje, desde que nació.\n\n#FutbolArgentino", None),
    ("2027-01-03 19:00", "En 2024 la AFA sacó los descensos cuando faltaban diez fechas. Es como cambiar el reglamento del truco cuando vas perdiendo. Tiene que haber siempre, también cuando no conviene.\n\n#LigaProfesional", "2027-01-03-descensos.png"),
]
MAX_FINALES = 8  # por corrida; el plan gratis de Buffer guarda hasta 10 en cola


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


def programar_agenda():
    """Deja en Buffer los tuits de AGENDA de las próximas 24 h, una sola vez cada uno."""
    ahora = ahora_ar()
    for cuando, texto, imagen in AGENDA:
        momento = datetime.strptime(cuando, "%Y-%m-%d %H:%M").replace(tzinfo=AR)
        clave = f"gol-agenda-{cuando}"
        if not ahora < momento <= ahora + timedelta(hours=24) or ya_hecho(clave):
            continue
        if publicar(CANAL, texto, momento, f"img/{imagen}" if imagen else None):
            marcar(clave)


def rehacer(cuando):
    """Cambia en la cola el tuit de AGENDA de `cuando` ("AAAA-MM-DD HH:MM") por su versión actual."""
    textos = [t for c, t, _ in AGENDA if c == cuando]
    if not textos:
        raise SystemExit(f"No hay nada en AGENDA para {cuando}.")
    momento = datetime.strptime(cuando, "%Y-%m-%d %H:%M").replace(tzinfo=AR)
    for post in cola(CANAL):
        if fecha(post["dueAt"]) == momento and not borrar(post["id"]):
            raise SystemExit("No se pudo borrar el anterior: no programo el nuevo, para no duplicar.")
    desmarcar(f"gol-agenda-{cuando}")
    programar_agenda()


def main():
    if not ACTIVO:
        print("GOL GOL GOL en X todavía apagado (ACTIVO = False): no se publica nada.")
        return
    hoy = ahora_ar().date()
    fixtures = api("/api/fixtures")

    if ahora_ar().time() < time(12, 0):  # los posts de la mañana no salen tarde
        cuando = datetime.combine(hoy, HORA, tzinfo=AR)
        clave = f"gol-hoy-{hoy}"
        t = None if ya_hecho(clave) else post_hoy_se_juega(fixtures, hoy)
        if t and publicar(CANAL, t, cuando):
            marcar(clave)

    texto = CAMPANA.get(hoy.isoformat())
    clave = f"gol-campana-{hoy}"
    if texto and not ya_hecho(clave) and ahora_ar().time() < time(22, 0):
        if publicar(CANAL, texto, datetime.combine(hoy, HORA_CAMPANA, tzinfo=AR)):
            marcar(clave)

    programar_agenda()

    try:  # si falla, el resto sale igual
        if pases.prendido():
            pases.correr(CANAL, (api("/api/pases") or {}).get("items") or [])
    except Exception as e:
        print(f"::warning::Pases en X: {e}")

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
