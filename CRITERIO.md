# Criterio editorial (lo lee la actualización automática en cada corrida)

Correcciones del dueño del sitio. Cada vez que corrige algo, se suma acá: así la próxima edición sale mejor.
Lo marcado con (código) además lo hace cumplir `scripts/auto.mjs`, aunque la IA se equivoque.

## Qué entra

- Fútbol de Estudiantes: el plantel profesional, el DT, partidos, mercado de pases, lesiones, calendario, rivales.
- Info institucional y de socios: sí (entradas, ventanas, socios, asamblea, elecciones, obras).
- Nada de otros deportes (básquet, vóley, hockey, etc.) ni inferiores, Reserva o femenino. (código)

## Cómo se escribe

- "El Principito" es José Sosa: se puede usar.
- AFA y Liga Profesional: se pueden tratar casi como lo mismo.
- No agregar lugares, fechas, cifras ni nombres que no estén en las notas.

## Correcciones del 13/12/2026

- Puestos: el de un jugador del Pincha sale del plantel de ESPN (`npm run datos` lo deja en `cobertura/datos.json › puestos`); el de un jugador de otro club, solo si lo dice la nota. Mancuso es defensor (lateral), Gallardo (San Lorenzo) es mediocampista. (código: se le pasa a la IA)
- Montos: "oferta millonaria" se dice así; no agregar moneda ni cifra que la nota no dice (ni en las traducciones).
- Notipinchas: nada de notas donde "estudiantes" son alumnos (universidades, escuelas, promedios), ni previas o crónicas recicladas de partidos que no son el último ni el próximo. (código: cobertura)
- Notas del club de otros deportes aunque el título no lo diga ("Traspié en San Nicolás" era básquet). (código)

## Corrección del 18/12/2026

- Notipinchas: "Estudiantes celebró doble triunfo y subió al podio" (El Día) era básquet y el título no lo decía. Solo fútbol o institucional; un "doble triunfo", un "podio" o una "medalla" sin partido de fútbol es otro deporte y no va. (código)

## Corrección del 19/12/2026

- Titulares informativos, nunca misteriosos: el dato va en el título (quién, qué, resultado). "River avanza en su objetivo de fichar a un jugador del Pincha" estaba mal: el jugador era Tomás Palacios y tenía que decirlo. Tampoco títulos genéricos ("Estudiantes busca refuerzos y confirma renovaciones") ni vagos ("Se resolvió el conflicto de Farías" → "San Lorenzo pagó y Farías no vuelve"). Vale para el titular del día, las Siete, las traducciones y el posteo de X. (código: se descartan títulos con "un jugador del Pincha", "el motivo", "¿…?", "sorpresa", etc.)
- Traducciones: los años van sin separador (2030, no "2,030"). (código)

## Corrección del 20/12/2026

- Nunca publicar una nota si no está comprobado que tiene menos de 3 días. "Avanza el acuerdo con Foster Gillett pese a denuncias" (Infocielo, vía Google Noticias) era una nota vieja que Google mostró con fecha de hoy, y sobre un tema sensible. La fecha que vale es la que pone el medio en su nota, no la de Google. Sin fecha comprobada, no va: ni en las Siete, ni en Notipinchas, ni en X. (código: cobertura abre cada nota de Google en el medio y descarta las viejas o sin fecha)

## Corrección del 21/12/2026

- Títulos bien escritos: una oración con sujeto y verbo, no un telegrama. "Tomás Palacios compra definitiva, contrato hasta 2030" → "Estudiantes compró a Tomás Palacios y firmó hasta 2030". (código: una segunda pasada de IA corrige los textos)
- No mezclar datos de dos noticias: Mancuso salió como "defensor del Inter de Milán", que era el club de Palacios. (código: un nombre que no está en la nota de esa noticia la deja afuera)
- Repetidas: de un día al otro siguen como mucho 2 de las 7, salvo que haya un hecho nuevo y el título lo cuente, o que no haya otras noticias. (código)
- Traducciones: "albirroja" es red-and-white / alvirrubra, nunca con azul; en portugués, "meio-campista", no "midfielder". (código)
- No dar por hecho lo que todavía no pasó: si la nota dice "se sortea", no va "sortearon". (código: se rechaza esa corrección)
- Hay dos Medina: Alexander es el DT y Cristian es futbolista. No mezclarlos.

## Corrección del 22/12/2026

- Salió como titular que el sorteo de la Copa Argentina "se realizó hoy" y dejó a Estudiantes y Gimnasia como cabezas de serie. Las notas decían que se sorteaba esa tarde. Lo que está anunciado va en presente o futuro, con su hora; si dos medios no coinciden en un dato, ese dato no va. (código: cada noticia se compara con el texto completo de su nota; si un nombre, una cifra o un hecho en pasado no está ahí, no sale)
- Cristian Medina no es jugador del club (22/12/2026: está sin club). Un video o un rumor no es un regreso.

## Corrección del 23/12/2026

- Salió "Se sortea el fixture de la Copa Argentina… queda como cabeza de serie" un día después del sorteo, sin el rival (Arsenal). Lo anunciado que ya pasó se cuenta con su resultado. (código: una previa de ayer no se usa como fuente, y la corrección de redacción no puede cambiar el tiempo del hecho)
- "Alario confirmó…" cuando lo contaban fuentes del medio: "confirmó", "dijo" o "aseguró" van solo si la nota cita a esa persona.
- Si las notas no coinciden en una cifra (la oferta de Boca por Tiago Palacios), se saca la cifra, no la noticia. (código: se reescribe una vez y se vuelve a comprobar)
