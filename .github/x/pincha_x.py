"""El Pincha Hoy -> X. EN DESUSO desde el 22/12/2026: la cuenta de X pasó a ser de GOL GOL GOL (ver gol_x.py).

- Todos los dias a las 7:00 ART: el titular del dia + link a la pagina del dia (/dia/AAAA-MM-DD/,
  una URL nueva por dia que suma visitas y se indexa), #EDLP #EstudiantesLP,
  y una linea a la misma pagina en otro idioma (rota en/pt): la semillita global.
- Dia de partido (proximos[0] es hoy): un segundo post 2 h antes del inicio.

Lee data/home.json y data/i18n/home.<idioma>.json. Uso:
  python3 pincha_x.py --data ../../data [--fecha AAAA-MM-DD]
"""
import argparse
import json
import os
from datetime import datetime, time, timedelta

from buffer_x import AR, ahora_ar, ajustar, largo_x, marcar, publicar, ya_hecho

CANAL = "6af9e06aece6dfde5fd48ed5"  # @ElPinchaHoy en Buffer
SITIO = "https://elpinchahoy.com.ar"
HASHTAGS = "#EDLP #EstudiantesLP #LaPlata"
HORA = time(7, 0)
TITULO = "Todos los días a las 7\nLas 7 noticias del Pincha"

OTROS = [  # (idioma, invitacion en ese idioma)
    ("en", "🌍 In English"),
    ("pt", "🌍 Em português"),
]


def leer(ruta):
    try:
        return json.load(open(ruta, encoding="utf-8"))
    except Exception:
        return {}


def utm(url, campana):
    return f"{url}?utm_source=x&utm_medium=social&utm_campaign={campana}"


def pagina_dia(hoy, idioma=""):
    return f"{SITIO}/{idioma + '/' if idioma else ''}dia/{hoy.isoformat()}/"


def post_diario(home, hoy):
    titular = ((home.get("hoy") or {}).get("titular") or "").strip()
    saludo = f"☀️ Buen día, pincha. {titular}" if titular else "☀️ Buen día, pincha."
    cabeza = f"{TITULO}\n\n{saludo}"
    idioma, invitacion = OTROS[hoy.toordinal() % len(OTROS)]
    pie = "\n".join([
        f"Lo importante del Pincha en un minuto 👉 {utm(pagina_dia(hoy), 'dia-' + hoy.isoformat())}",
        f"{invitacion}: {utm(pagina_dia(hoy, idioma), 'dia-' + hoy.isoformat())}",
        HASHTAGS,
    ])
    texto = ajustar(cabeza, [], pie)
    if largo_x(texto) > 280:  # con el titulo fijo, un titular largo no entra: va sin titular
        texto = ajustar(f"{TITULO}\n\n☀️ Buen día, pincha.", [], pie)
    return texto


def post_partido(home, hoy):
    """Devuelve (texto, cuando) si el Pincha juega hoy; si no, None."""
    prox = (home.get("proximos") or [None])[0]
    if not prox or not prox.get("fecha"):
        return None
    try:
        inicio = datetime.fromisoformat(prox["fecha"]).astimezone(AR)
    except ValueError:
        return None
    if inicio.date() != hoy:
        return None
    torneo = " · ".join(x for x in (prox.get("torneo"), prox.get("instancia")) if x)
    cabeza = f"⚽ Hoy juega el Pincha: Estudiantes vs {prox.get('rival', '')}"
    datos = [f"🕐 {inicio.strftime('%H:%M')} h" + (f" · {torneo}" if torneo else "")]
    if prox.get("estadio"):
        datos.append(f"🏟️ {prox['estadio']}")
    pie = "\n".join([
        f"Seguilo en vivo 👉 {utm(SITIO + '/', 'partido-' + hoy.isoformat())}",
        HASHTAGS,
    ])
    cuando = max(inicio - timedelta(hours=2), datetime.combine(hoy, time(8, 0), tzinfo=AR))
    return ajustar(cabeza, datos, pie), cuando


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--fecha")
    a = ap.parse_args()
    hoy = datetime.strptime(a.fecha, "%Y-%m-%d").date() if a.fecha else ahora_ar().date()
    home = leer(os.path.join(a.data, "home.json"))
    if not home:
        print("::warning::No pude leer data/home.json; hoy no sale nada.")
        return

    if not a.fecha:  # corrida real: solo con la edicion del dia y antes del mediodia
        if ahora_ar().time() > time(12, 0):
            print("Ya pasó el mediodía: el post del día no sale tarde.")
            return
        if not str(home.get("actualizado", "")).startswith(hoy.isoformat()):
            print("Todavía no está la edición de hoy; espero la próxima actualización.")
            return

    clave = f"pincha-{hoy.isoformat()}"
    if ya_hecho(clave):
        print(f"{clave}: ya programado.")
    elif publicar(CANAL, post_diario(home, hoy), datetime.combine(hoy, HORA, tzinfo=AR)):
        marcar(clave)

    partido = post_partido(home, hoy)
    clave = f"pincha-partido-{hoy.isoformat()}"
    if partido and not ya_hecho(clave) and publicar(CANAL, *partido):
        marcar(clave)


if __name__ == "__main__":
    main()
