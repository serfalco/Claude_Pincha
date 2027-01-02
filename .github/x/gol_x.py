"""GOL GOL GOL -> X (la cuenta que antes era @ElPinchaHoy, mismo canal de Buffer).

- Todos los dias a las 9:00 ART: tres titulares del dia, de clubes distintos (primero los grandes),
  + link a golgolgol.com.ar. Sale solo si hay titulares de las ultimas 24 h.
- AGENDA: tuits con día, hora e imagen propia.
- Cada partido de Primera terminado (ultimas 30 h): "Final: A 2-1 B", al momento.
- Dia con partidos: "Hoy se juega" a las 9:00 con los horarios.

Lee la API publica de golgolgol.com.ar (/api/headlines y /api/fixtures). Uso:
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
    ("2027-01-07 19:00", "Tranqui, hincha o enfermo: elegís cuánto te avisamos al celu cuando juega tu club. "
     "Con la mano en el corazón, ¿cuál sos?\n\nhttps://golgolgol.com.ar/alertas/\n#FutbolArgentino", "2027-01-02-que-hincha.png"),
    ("2027-01-04 19:00", "Elegís tu club y el sitio se pone tu camiseta. Están los 30 de Primera. ¿Vos de quién sos?\n\n"
     "https://golgolgol.com.ar/clubes/\n#LigaProfesional #FutbolArgentino", "2027-01-04-tu-club.png"),
    # Tuits largos de presentación (la cuenta es paga: hasta 25.000 caracteres).
    ("2027-01-01 19:00", """Hola, somos GOL GOL GOL. Somos nuevos, nos siguen cuatro gatos y uno es mi vieja.

Hicimos el sitio que queríamos tener como hinchas: entrás, elegís tu club y se pone tu camiseta. Tus colores, tus noticias, tu próximo partido. Los otros 29 también están, pero atrás tuyo, como corresponde.

Cuando arranque el Apertura vas a tener los resultados en vivo, las tablas, las formaciones y avisos de gol en el celu.

Es gratis y no te vamos a pedir que apuestes a nada. Bastante sufrís ya.

Pasá, que recién abrimos: https://golgolgol.com.ar

#FutbolArgentino""",
     "2027-01-01-hola.png"),
    ("2027-01-03 19:00", """Domingo, asado familiar, juega tu equipo. Tenés el celu abajo de la mesa y tu suegra te está hablando.

Para eso estamos. En GOL GOL GOL activás los avisos de tu club y te llegan los goles, las rojas y el resultado, aunque tengas la web cerrada. Sin bajar nada y sin crear una cuenta. En iPhone, primero agregá el sitio a la pantalla de inicio.

Y si podés mirar, está el partido en vivo, con el resto de la fecha al lado.

Dejalo listo ahora, que el Apertura arranca en tres semanas y tu suegra ya está calentando: https://golgolgol.com.ar/alertas/

#Apertura2027 #FutbolArgentino""",
     "2027-01-03-suegra.png"),
    ("2027-01-05 19:00", """Falta poco para que vuelva el fútbol y ya leíste tres veces que un 9 "está a detalles".

Mientras tanto, en GOL GOL GOL tenés:
⚽ Noticias de tu club todos los días
📅 Los amistosos de enero
🏆 Los títulos de cada club
🆚 El historial contra ese que no querés nombrar

Y cuando arranque el torneo, resultados en vivo, tablas y formaciones.

Todo gratis y en los colores de tu club. ¿De quién sos? https://golgolgol.com.ar/clubes/

#FutbolArgentino""",
     "2027-01-05-detalles.png"),
    ("2027-01-06 19:00", """Boca y River jugaron 65 superclásicos oficiales desde 2000. Boca ganó 22, River ganó 21 y empataron 22. Goles: 67 cada uno.

O sea, más de 25 años a los gritos en el asado para terminar casi iguales. Igual el domingo tu cuñado te va a decir que no hay comparación.

En GOL GOL GOL está el historial completo, partido por partido, para que discutas con pruebas. Y si lo tuyo es otro clásico, también está.

Llevalo al asado: https://golgolgol.com.ar/historial/boca-juniors-vs-river-plate/

#Boca #River""",
     "2027-01-06-historial.png"),
    ("2027-01-08 19:00", """Diccionario para sobrevivir al mercado de pases:

"Hay interés": alguien vio un video suyo.
"Hubo un llamado": no atendió nadie.
"Gusta mucho": a nosotros también, y no por eso viene.
"Se enfrió": nunca estuvo caliente.
"Pasó la revisión médica": ahora sí, andá averiguando el precio de la camiseta.

En GOL GOL GOL te contamos los pases de tu club y te decimos qué es rumor, qué está avanzado y qué es un hecho, con el periodista que lo contó. Así sabés cuándo ilusionarte y cuándo seguir con la siesta.

https://golgolgol.com.ar/mercado/

#MercadoDePases""",
     "2027-01-08-diccionario.png"),
    ("2027-01-10 19:00", """En 2026 los clubes argentinos ganaron nueve títulos y se los repartieron entre seis: Boca tres, River dos, y Lanús, Belgrano, Central y Estudiantes uno cada uno.

Si el tuyo no está en la lista, bienvenido: somos 24 clubes y el asado lo hacemos igual.

Lo bueno de enero es que hoy estamos todos a la misma distancia de la vuelta olímpica. Dura hasta la primera fecha, así que aprovechá.

Los títulos de tu club, uno por uno, están en GOL GOL GOL: https://golgolgol.com.ar/palmares/

#FutbolArgentino""",
     "2027-01-10-nueve.png"),
    # Los diez del 12 al 22/1 (OK de Tres 31/12/2026).
    ("2027-01-12 19:00", """Hay preguntas importantes en la vida: ¿me querés?, ¿tenemos hijos?, ¿de qué trabajás? Y después está la que hacemos todas las semanas: ¿a qué hora juega?

En GOL GOL GOL cada club tiene su página con esa respuesta y nada de vueltas: día, rival, de local o de visitante, y los partidos que siguen. Cuando confirman la hora, aparece sola.

También te dice cuándo es el clásico, para que nadie te arme un casamiento ese domingo.

La de Boca, que es la que más nos piden: https://golgolgol.com.ar/clubes/boca-juniors/cuando-juega/

#Boca #Apertura2027""",
     "2027-01-12-cuando.png"),
    ("2027-01-13 19:00", """Belgrano y Talleres jugaron 43 clásicos oficiales desde 2000. Talleres ganó 11, Belgrano 10 y los otros 22 fueron empates.

Más de la mitad de las veces, en Córdoba nadie pudo gastar a nadie al día siguiente. Para un cordobés eso no es un empate, es una tortura.

El historial completo, partido por partido, está en GOL GOL GOL. Úsese con responsabilidad y con fernet: https://golgolgol.com.ar/historial/belgrano-vs-talleres/

#Belgrano #Talleres""",
     "2027-01-13-cordoba.png"),
    ("2027-01-14 19:00", """El amistoso de verano no vale nada. Por eso lo vamos a mirar entero, vamos a insultar al lateral nuevo a los diez minutos y vamos a decir que un pibe de la reserva es el próximo diez de la Selección.

Lo que se viene: mañana Estudiantes contra Banfield, el sábado Gimnasia contra Colo Colo y el martes River contra Inter Miami.

En GOL GOL GOL están los amistosos con día y hora. Los que se confirman se van sumando: https://golgolgol.com.ar/envivo/

#FutbolArgentino""",
     "2027-01-14-amistoso.png"),
    ("2027-01-16 19:00", """Todos tenemos un tío que cuenta como título un cuadrangular en Mar del Plata.

En GOL GOL GOL no contamos copas falopas. El palmarés tiene 316 títulos oficiales en 26 competiciones, cada uno con su año y su fuente. Amistosos, cuadrangulares y copas de verano quedan afuera, aunque el tío llore.

Buscá tu club y llevá el número a la próxima discusión. Si te da bajo, siempre podés decir que lo importante es el sentimiento: https://golgolgol.com.ar/palmares/

#FutbolArgentino""",
     "2027-01-16-falopas.png"),
    ("2027-01-17 19:00", """En 2027 hay trece equipos argentinos en las copas.

🏆 Libertadores: Boca, River, Belgrano, Platense, Central, Argentinos e Independiente Rivadavia, que arranca en la fase previa.
🏆 Sudamericana: Gimnasia, Vélez, Instituto, Lanús, Estudiantes y Barracas.

Sumale el torneo y la Copa Argentina, y vas a tener fútbol casi toda la semana. Andá avisando en el trabajo que este año venís flojo de defensas.

Quién juega qué, y por qué se clasificó, está en GOL GOL GOL: https://golgolgol.com.ar/copas/

#Libertadores #Sudamericana""",
     "2027-01-17-copas.png"),
    ("2027-01-18 19:00", """Falta menos de una semana para que arranque el Apertura. Tu cuñado ya tiene el once. El del kiosco tiene el once. El único que todavía duda es el técnico, que es al que le pagan.

En GOL GOL GOL podés armar el tuyo: elegís tu club, ponés a tus once y te queda una imagen para mandarla al grupo de WhatsApp y que te digan que no sabés nada.

Dale, demostrá que el problema siempre fue que no te llamaron a vos: https://golgolgol.com.ar/once/

#Apertura2027 #FutbolArgentino""",
     "2027-01-18-once.png"),
    ("2027-01-19 12:00", """Hoy a las 20 River recibe a Inter Miami en el Monumental. Es un amistoso, así que el hincha ya tiene las dos frases preparadas.

Si gana: "este equipo está para todo".
Si pierde: "era un amistoso, había que probar".

Las dos son válidas y ninguna se puede discutir hasta el domingo, cuando arranca el Apertura contra Gimnasia.

El próximo partido de River y todos los que siguen están en GOL GOL GOL: https://golgolgol.com.ar/clubes/river-plate/cuando-juega/

#River #InterMiami""",
     "2027-01-19-miami.png"),
    ("2027-01-20 19:00", """Vuelve el fútbol. En la primera fecha del Apertura hay Estudiantes contra Boca, River contra Gimnasia, Racing contra Godoy Cruz, Lanús contra San Lorenzo, Tigre contra Vélez y partido para todos los demás.

Después de un verano entero leyendo rumores y mirando amistosos, por fin tenemos una excusa seria para no ir a ningún cumpleaños.

Andá avisando en tu casa. Mejor hoy, con flores, que el domingo, con el televisor prendido.

La fecha completa está en GOL GOL GOL, y cuando ruede la pelota la seguís en vivo desde ahí: https://golgolgol.com.ar/fecha/

#Apertura2027 #LigaProfesional""",
     "2027-01-20-finde.png"),
    ("2027-01-21 19:00", """Atención: en este momento tu equipo está puntero.

Cero puntos, cero derrotas y el arco invicto. No importa de quién seas, ni lo que pasó el año pasado, ni ese 9 que no llegó. Hoy estás primero.

Sacale captura, porque hay otros 29 en la misma y esto no dura. Cuando arranque la fecha vas a tener la tabla actualizada en GOL GOL GOL, para mirarla con orgullo o para hacerte el que no la viste.

Elegí tu club y disfrutá mientras puedas: https://golgolgol.com.ar/clubes/

#Apertura2027 #LigaProfesional""",
     "2027-01-21-puntero.png"),
    ("2027-01-22 12:00", """Repaso antes de que arranque el Apertura:

✅ La camiseta de la suerte, sin lavar desde la última vez que ganaron.
✅ El lugar del sillón. Si te movés y nos hacen un gol, es culpa tuya.
✅ El que trae mala suerte, invitado a mirar el partido en otra casa.
❓ Los avisos de GOL GOL GOL, para enterarte de los goles, las rojas y el resultado aunque te toque bautismo.

Lo último se arregla en un minuto, gratis y sin crear una cuenta: https://golgolgol.com.ar/alertas/

Lo de la camiseta, consultalo con quien convivas.

#Apertura2027 #FutbolArgentino""",
     "2027-01-22-listo.png"),
]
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


def programar_agenda():
    """Deja en Buffer los tuits de AGENDA de las próximas 96 h, una sola vez cada uno."""
    ahora = ahora_ar()
    for cuando, texto, imagen in AGENDA:
        momento = datetime.strptime(cuando, "%Y-%m-%d %H:%M").replace(tzinfo=AR)
        clave = f"gol-agenda-{cuando}"
        if not ahora < momento <= ahora + timedelta(hours=96) or ya_hecho(clave):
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

    programar_agenda()

    try:  # apagado hasta que Tres lo apruebe (ACTIVO en pases.py); si falla, el resto sale igual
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
