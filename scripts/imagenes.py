#!/usr/bin/env python3
"""Genera las versiones web de las fotos del banco (imagenes/indice.json).

Por cada foto con "usos" (p. ej. ["hoy"]) recorta al formato de cada uso, centrado en "foco",
y escribe AVIF + JPG en cada ancho: imagenes/web/<id>/<uso>-<ancho>.{avif,jpg}.
También la foto de Hoy de cada día del historial (data/dias/*.json → "foto") y, para cada día,
la imagen para compartir (WhatsApp, redes): imagenes/web/og/<AAAA-MM-DD>.jpg, 1200×630,
y la placa vertical de "Las 7 del Pincha" del día de la home (estados de WhatsApp, historias):
imagenes/web/placa/<AAAA-MM-DD>.jpg, 1080×1920, con la foto de Hoy y los 7 títulos (en español).
Borra las versiones de fotos que ya no se usan. Es idempotente.

Uso:  python3 scripts/imagenes.py          (requiere Pillow ≥ 11 con AVIF: pip install pillow)
El build (Node, sin dependencias) solo copia imagenes/web/ al sitio y valida que exista lo que se usa.
"""
import json, shutil, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps, features

RAIZ = Path(__file__).resolve().parent.parent
BANCO = RAIZ / 'imagenes'
WEB = BANCO / 'web'
OG = WEB / 'og'
PLACA = WEB / 'placa'
PLACA_ACTIVA = False  # True para volver a generar la placa de las 7
DIAS = RAIZ / 'data' / 'dias'
HOME = RAIZ / 'data' / 'home.json'

# Formatos del sitio. Única fuente de verdad: si cambia algo acá, cambia en todo el sitio.
FORMATOS = json.loads((BANCO / 'formatos.json').read_text())['formatos']


def recortar(im, proporcion, foco):
    """Recorte de la mayor área con esa proporción, lo más centrada posible en el foco (x, y de 0 a 1)."""
    w, h = im.size
    if w / h > proporcion:
        nw, nh = round(h * proporcion), h
    else:
        nw, nh = w, round(w / proporcion)
    x = min(max(round(foco[0] * w - nw / 2), 0), w - nw)
    y = min(max(round(foco[1] * h - nh / 2), 0), h - nh)
    return im.crop((x, y, x + nw, y + nh))


FUENTES = ['/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']


def fuente(tam):
    for f in FUENTES:
        if Path(f).exists():
            return ImageFont.truetype(f, tam)
    return ImageFont.load_default(tam)


CJK = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
OG_VERSION = 'v2'  # subir si cambia el diseño: se regeneran todas
PLACA_VERSION = 'p1'


def chips(d, x, y, tam=30, fondo=(255,255,255), texto=(17,17,19), primero=(215,24,42), alto=None, gap=12):
    """ES · EN · PT · 中文 · हिन्दी como fichas. Devuelve el ancho total."""
    alto = alto or int(tam*1.75); x0=x
    for i,(t,f) in enumerate([('ES',FUENTES[0]),('EN',FUENTES[0]),('PT',FUENTES[0]),('中文',CJK),('हिन्दी',FUENTES[0])]):
        font = ImageFont.truetype(f, int(tam*0.95), index=2) if f == CJK and Path(CJK).exists() else fuente(tam)
        w = d.textlength(t, font=font); pw = w + tam*1.1
        d.rounded_rectangle([x, y, x+pw, y+alto], radius=alto//2, fill=primero if i==0 else fondo)
        bb = d.textbbox((0,0), t, font=font)
        d.text((x+(pw-w)/2, y+(alto-(bb[3]-bb[1]))/2-bb[1]), t, font=font, fill=(255,255,255) if i==0 else texto)
        x += pw + gap
    return x - gap - x0


def imagen_og(img, fecha, destino):
    """Imagen para compartir: foto a sangre, degradé, marca y fecha, franja a bastones. Sin texto en un idioma:
    sirve igual para las 5 versiones (el titular lo pone cada red debajo, desde og:title)."""
    W, H = 1200, 630
    src = ImageOps.exif_transpose(Image.open(BANCO / img['archivo'])).convert('RGB')
    foto = recortar(src, W / H, img.get('foco', [0.5, 0.5])).resize((W, H), Image.LANCZOS)
    capa = Image.new('L', (1, H))
    for y in range(H):
        t = max(0, (y - H * 0.38) / (H * 0.62))
        capa.putpixel((0, y), int(235 * t ** 1.3))
    negro = Image.new('RGB', (W, H), (14, 14, 16))
    foto = Image.composite(negro, foto, capa.resize((W, H)))
    d = ImageDraw.Draw(foto)
    # Franja a bastones (como la imagen de marca).
    for x in range(0, W, 60):
        d.rectangle([x, H - 34, x + 59, H], fill=(215, 24, 42) if (x // 60) % 2 == 0 else (255, 255, 255))
    logo = Image.open(BANCO / 'marca' / 'logo-og.png').convert('RGBA')
    foto.paste(logo, (56, H - 34 - 40 - logo.height), logo)
    x = 56 + logo.width + 26
    base = H - 34 - 40
    d.text((x, base - 118), 'EL PINCHA', font=fuente(34), fill=(255, 255, 255))
    d.text((x - 3, base - 82), 'HOY', font=fuente(78), fill=(215, 24, 42))
    a, m, dd = fecha.split('-')
    f = fuente(30)
    txt = f'7 noticias · {dd}/{m}'
    w = d.textlength(txt, font=f)
    d.rounded_rectangle([W - 56 - w - 36, base - 52, W - 56, base], radius=26, fill=(215, 24, 42))
    d.text((W - 56 - w - 18, base - 47), txt, font=f, fill=(255, 255, 255))
    # Los 5 idiomas, arriba a la izquierda (fichas).
    chips(d, 40, 34, tam=22, fondo=(255, 255, 255), gap=8)
    foto.save(destino, quality=82, optimize=True, progressive=True)


MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
DIAS_SEM = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']


def partir(d, texto, font, ancho):
    lineas, actual = [], ''
    for p in texto.split():
        prueba = f'{actual} {p}'.strip()
        if d.textlength(prueba, font=font) <= ancho or not actual:
            actual = prueba
        else:
            lineas.append(actual); actual = p
    return lineas + [actual] if actual else lineas


def placa_siete(img, fecha, titulos, destino):
    """Placa vertical para estados e historias: foto de Hoy arriba, "Las 7 del Pincha", la fecha y los 7 títulos."""
    from datetime import date
    W, H, M = 1080, 1920, 72
    fondo = Image.new('RGB', (W, H), (23, 23, 26))
    alto_foto = 760
    if img:
        src = ImageOps.exif_transpose(Image.open(BANCO / img['archivo'])).convert('RGB')
        foto = recortar(src, W / alto_foto, img.get('foco', [0.5, 0.5])).resize((W, alto_foto), Image.LANCZOS)
        capa = Image.new('L', (1, alto_foto))
        for y in range(alto_foto):
            capa.putpixel((0, y), int(255 * max(0, (y - alto_foto * 0.35) / (alto_foto * 0.65)) ** 1.2))
        foto = Image.composite(Image.new('RGB', (W, alto_foto), (23, 23, 26)), foto, capa.resize((W, alto_foto)))
        fondo.paste(foto, (0, 0))
    d = ImageDraw.Draw(fondo)
    for x in range(0, W, 60):  # bastones arriba y abajo
        col = (215, 24, 42) if (x // 60) % 2 == 0 else (255, 255, 255)
        d.rectangle([x, 0, x + 59, 22], fill=col)
        d.rectangle([x, H - 28, x + 59, H], fill=col)
    dt = date.fromisoformat(fecha)
    y = alto_foto - 250
    fecha_txt = f'{DIAS_SEM[dt.weekday()]} {dt.day} de {MESES[dt.month - 1]}'.upper()
    fp = fuente(32); wf = d.textlength(fecha_txt, font=fp)
    d.rounded_rectangle([M, y, M + wf + 40, y + 56], radius=28, fill=(215, 24, 42))
    d.text((M + 20, y + 8), fecha_txt, font=fp, fill=(255, 255, 255))
    d.text((M - 4, y + 70), 'Las 7 del Pincha', font=fuente(96), fill=(255, 255, 255))
    # Lista: usa todo el alto entre el título y el pie (letra más grande si entra).
    arriba, abajo = alto_foto + 10, H - 230
    ancho = W - 2 * M - 96
    for tam in (54, 50, 46, 42, 38):
        f_tit = fuente(tam); paso = round(tam * 1.28)
        lineas = [partir(d, t, f_tit, ancho) for t in titulos]
        texto = sum(len(l) for l in lineas) * paso
        if texto + 7 * 28 <= abajo - arriba:
            break
    hueco = min(70, (abajo - arriba - texto) / 7)
    y = arriba + (abajo - arriba - texto - 7 * hueco) / 2 + hueco / 2
    f_num = fuente(40)
    for i, ls in enumerate(lineas):
        cy = y + paso / 2
        d.ellipse([M, cy - 33, M + 66, cy + 33], fill=(215, 24, 42))
        n = str(i + 1); bb = d.textbbox((0, 0), n, font=f_num)
        d.text((M + 33 - (bb[2] - bb[0]) / 2 - bb[0], cy - (bb[3] - bb[1]) / 2 - bb[1]), n, font=f_num, fill=(255, 255, 255))
        for k, l in enumerate(ls):
            bb = d.textbbox((0, 0), l, font=f_tit)
            d.text((M + 96, y + k * paso + (paso - (bb[3] - bb[1])) / 2 - bb[1]), l, font=f_tit, fill=(255, 255, 255))
        y += len(ls) * paso + hueco
    logo = Image.open(BANCO / 'marca' / 'logo-og.png').convert('RGBA')
    logo = logo.resize((round(logo.width * 96 / logo.height), 96), Image.LANCZOS)
    fondo.paste(logo, (M, H - 28 - 48 - 96), logo)
    x = M + logo.width + 22
    d.text((x, H - 28 - 48 - 92), 'elpinchahoy.com.ar', font=fuente(42), fill=(255, 255, 255))
    d.text((x, H - 28 - 48 - 40), 'Todos los días a las 7', font=fuente(32), fill=(255, 90, 110))
    fondo.save(destino, quality=84, optimize=True, progressive=True)


def main():
    if not features.check('avif'):
        sys.exit('Pillow no tiene soporte AVIF: pip install -U pillow')
    indice = json.loads((BANCO / 'indice.json').read_text())
    por_id = {i['id']: i for i in indice['imagenes']}
    # Qué se necesita: los usos del índice + la foto de Hoy de cada día del historial y de la home.
    necesarias = {i['id']: set(i.get('usos', [])) for i in indice['imagenes']}
    fotos_dia = {}
    for f in sorted(DIAS.glob('*.json')) if DIAS.exists() else []:
        d = json.loads(f.read_text())
        if d.get('foto', {}).get('id'):
            fotos_dia[d['fecha']] = d['foto']['id']
    home = json.loads(HOME.read_text())
    if home.get('hoy', {}).get('foto', {}).get('id'):
        fotos_dia[home['actualizado'][:10]] = home['hoy']['foto']['id']
    for fid in fotos_dia.values():
        if fid not in por_id:
            sys.exit(f'Foto "{fid}" usada en el historial o en la home: no está en imagenes/indice.json')
        necesarias[fid].add('hoy')

    usadas = set()
    for img in indice['imagenes']:
        for uso in sorted(necesarias[img['id']]):
            if uso not in FORMATOS:
                sys.exit(f'{img["id"]}: uso desconocido "{uso}" (ver imagenes/formatos.json)')
            fmt = FORMATOS[uso]
            destino = WEB / img['id']
            usadas.add(img['id'])
            hechas = [destino / f'{uso}-{w}.{e}' for w in fmt['anchos'] for e in ('avif', 'jpg')]
            if all(p.exists() for p in hechas) and (destino / '.foco').exists() and (destino / '.foco').read_text() == json.dumps(img.get('foco')):
                continue  # ya está generada con el mismo recorte
            src = ImageOps.exif_transpose(Image.open(BANCO / img['archivo'])).convert('RGB')
            base = recortar(src, fmt['ancho'] / fmt['alto'], img.get('foco', [0.5, 0.5]))
            destino.mkdir(parents=True, exist_ok=True)
            for ancho in fmt['anchos']:
                if ancho > base.width:
                    print(f'  ⚠ {img["id"]}: {uso}-{ancho} se omite (la foto mide {base.width} px de ancho)')
                    continue
                alto = round(ancho * fmt['alto'] / fmt['ancho'])
                v = base.resize((ancho, alto), Image.LANCZOS)
                v.save(destino / f'{uso}-{ancho}.avif', quality=fmt['calidad']['avif'], speed=4)
                v.save(destino / f'{uso}-{ancho}.jpg', quality=fmt['calidad']['jpg'], optimize=True, progressive=True)
            (destino / '.foco').write_text(json.dumps(img.get('foco')))
            kb = sum(p.stat().st_size for p in destino.glob(f'{uso}-*')) // 1024
            print(f'✓ {img["id"]} · {uso} ({fmt["ancho"]}:{fmt["alto"]}) · {kb} KB en total')

    # Imagen para compartir de cada día (se regenera si cambió la foto del día).
    OG.mkdir(parents=True, exist_ok=True)
    reg_path = OG / 'indice.json'
    reg = json.loads(reg_path.read_text()) if reg_path.exists() else {}
    for fecha, fid in sorted(fotos_dia.items()):
        clave = f'{fid}|{json.dumps(por_id[fid].get("foco"))}|{OG_VERSION}'
        if reg.get(fecha) == clave and (OG / f'{fecha}.jpg').exists():
            continue
        imagen_og(por_id[fid], fecha, OG / f'{fecha}.jpg')
        reg[fecha] = clave
        print(f'✓ compartir {fecha} · {fid} · {(OG / f"{fecha}.jpg").stat().st_size // 1024} KB')
    reg_path.write_text(json.dumps(dict(sorted(reg.items())), indent=2) + '\n')

    # Placa de "Las 7 del Pincha" del día de la home (se regenera si cambian los títulos o la foto).
    siete = home.get('hoy', {}).get('siete', [])
    if PLACA_ACTIVA and len(siete) == 7:  # placa para estados: pausada por pedido del dueño (12/12/2026)
        import hashlib
        fecha = home['actualizado'][:10]
        fid = home['hoy'].get('foto', {}).get('id')
        titulos = [n['titulo'] for n in siete]
        clave = hashlib.sha1(json.dumps([PLACA_VERSION, fid, por_id.get(fid, {}).get('foco'), titulos], ensure_ascii=False).encode()).hexdigest()
        PLACA.mkdir(parents=True, exist_ok=True)
        reg_path = PLACA / 'indice.json'
        reg = json.loads(reg_path.read_text()) if reg_path.exists() else {}
        if reg.get(fecha) != clave or not (PLACA / f'{fecha}.jpg').exists():
            placa_siete(por_id.get(fid), fecha, titulos, PLACA / f'{fecha}.jpg')
            reg[fecha] = clave
            print(f'✓ placa {fecha} · {(PLACA / f"{fecha}.jpg").stat().st_size // 1024} KB')
        reg_path.write_text(json.dumps(dict(sorted(reg.items())), indent=2) + '\n')

    for d in WEB.iterdir():
        if d.is_dir() and d.name not in ('og', 'placa') and d.name not in usadas:
            shutil.rmtree(d)
            print(f'− {d.name} (ya no se usa)')


if __name__ == '__main__':
    main()
