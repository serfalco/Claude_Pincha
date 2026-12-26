"""Placas de GOL GOL GOL para X (1600x900), con la estética aprobada por Tres (26/12/2026).

Fondo casi negro, una sola idea en letra enorme, una frase en color, un tipito grande y la firma.
Necesita Pillow. Tipografías (OFL) y tipitos en placa/.
"""
import os

from PIL import Image, ImageDraw, ImageFilter, ImageFont

AQUI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "placa")
ANCHO, ALTO = 1600, 900
FONDO, BLANCO, GRIS, CELESTE = "#14161c", "#ffffff", "#aab0bd", "#6cb4e8"
# Color de cada club, elegido para que se lea sobre el fondo oscuro.
COLORES = {
    "argentinos-juniors": "#ff4b55", "atletico-tucuman": "#6cb4e8", "banfield": "#35c46a",
    "barracas-central": "#ff4b55", "belgrano": "#6cb4e8", "boca-juniors": "#ffc72c",
    "central-cordoba": "#c9ced8", "defensa-y-justicia": "#ffd400", "deportivo-madryn": "#ffd100",
    "deportivo-riestra": "#c9ced8", "estudiantes-la-plata": "#ff4b55", "gimnasia-la-plata": "#7f9bff",
    "gimnasia-mendoza": "#c9ced8", "godoy-cruz": "#7f9bff", "huracan": "#ff4b55",
    "independiente": "#ff4b55", "independiente-rivadavia": "#7f9bff", "instituto": "#ff4b55",
    "lanus": "#e0596b", "newells-old-boys": "#ff4b55", "platense": "#c98d5e", "racing-club": "#6cb4e8",
    "river-plate": "#ff4b55", "rosario-central": "#ffd100", "san-lorenzo": "#ff4b55",
    "sarmiento": "#35c46a", "talleres": "#7f9bff", "tigre": "#7f9bff", "union": "#ff4b55",
    "velez-sarsfield": "#7f9bff",
}


def anton(cuerpo):
    return ImageFont.truetype(os.path.join(AQUI, "Anton.ttf"), cuerpo)


def inter(cuerpo):
    f = ImageFont.truetype(os.path.join(AQUI, "Inter.ttf"), cuerpo)
    f.set_variation_by_axes([14, 600])
    return f


def tipito(club, cara, alto):
    ruta = os.path.join(AQUI, "tipitos", f"{club}-{cara}.webp")
    if not os.path.exists(ruta):
        ruta = os.path.join(AQUI, "tipitos", f"general-{cara}.webp")
    im = Image.open(ruta).convert("RGBA")
    im = im.resize((round(im.width * alto / im.height), alto), Image.LANCZOS)
    borde = 6
    lienzo = Image.new("RGBA", (im.width + 2 * borde, im.height + borde))
    lienzo.paste(im, (borde, borde), im)
    alfa = lienzo.getchannel("A").filter(ImageFilter.MaxFilter(2 * borde + 1))
    halo = Image.new("RGBA", lienzo.size, BLANCO)
    halo.putalpha(alfa)
    halo.alpha_composite(lienzo)
    return halo


def dibujar(salida, renglones, bajada, club, cara):
    """`renglones`: [(texto, en_color)], hasta tres. `club`: id o "general"."""
    placa = Image.new("RGB", (ANCHO, ALTO), FONDO)
    d = ImageDraw.Draw(placa)
    # La letra más grande que entre a lo ancho (sin pisar al tipito) y a lo alto.
    maximo = 210 if len(renglones) <= 2 else 168
    cuerpo = next(c for c in range(maximo, 60, -2)
                  if max(d.textlength(t, font=anton(c)) for t, _ in renglones) <= 960)
    alto_tipito = 620
    dibujo = tipito(club, cara, alto_tipito)
    if dibujo.width > 640:
        dibujo = tipito(club, cara, round(alto_tipito * 640 / dibujo.width))
    placa.paste(dibujo, (ANCHO + 40 - dibujo.width, ALTO - dibujo.height), dibujo)

    y, paso = 70, round(cuerpo * 1.14)
    for texto, en_color in renglones:
        d.text((80, y + paso / 2), texto, font=anton(cuerpo), anchor="lm",
               fill=COLORES.get(club, CELESTE) if en_color else BLANCO)
        y += paso
    d.text((84, y + 24), bajada, font=inter(48), fill=BLANCO)
    d.text((84, ALTO - 132), "GOL GOL GOL", font=anton(38), fill=BLANCO)
    d.text((84, ALTO - 82), "golgolgol.com.ar", font=inter(24), fill=GRIS)
    placa.save(salida)
