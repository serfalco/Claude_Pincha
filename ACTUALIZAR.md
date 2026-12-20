# Instrucciones de actualización automática

Este archivo lo sigue la tarea programada que mantiene El Pincha Hoy. Corre **una vez por día, a las 07:07** hora argentina (desde el 29/11/2026, con la temporada terminada): pasa al día nuevo y suma lo del día anterior y de la mañana, antes del posteo de X de las 09:47. Cuando vuelva la competencia se puede volver a varias corridas por día.
**Criterio editorial:** `CRITERIO.md` (fútbol de Estudiantes e institucional; nada de otros deportes ni inferiores). Manda sobre lo de abajo.

**Actualización sin Claude:** `.github/workflows/actualizar.yml` hace lo mismo todos los días a las 07:07 en GitHub Actions (`scripts/auto.mjs`, con IA gratis: Gemini o GitHub Models; sin IA, modo respaldo). Si Claude ya actualizó ese día, no hace nada. Se puede correr a mano desde la pestaña Actions ("Run workflow").
El Worker `futbol-horarios` (Cloudflare, código en `workers/futbol-horarios`) dispara ese workflow a horario, porque los cron de GitHub llegan con muchas horas de atraso. Necesita el secreto `GH_TOKEN`.

Objetivo: que `data/home.json` y sus traducciones reflejen **cómo está hoy Estudiantes de La Plata**.

## Reglas de oro

1. **Nunca inventar.** Cada dato (resultado, fecha, hora, tabla, socios, noticia) tiene que salir de una fuente verificable encontrada en esta corrida. Si no se puede confirmar, se deja el valor anterior.
2. **Dos fuentes para lo crítico**: resultados, fechas y horarios de partidos. Si las fuentes no coinciden, no se cambia y se anota en el resumen.
3. Horarios siempre en **hora argentina** (`-03:00`). Atención con páginas que muestran otra zona horaria.
4. **Textos propios**, nunca copiados: titulares y bajadas reescritos, cortos, en tono de hincha pero informativo.
5. Cada corrida pasa al día nuevo, así que siempre hay commit.

## Verificación (obligatoria antes de publicar)

Lo que ya está publicado también se verifica: una noticia de ayer puede haber dejado de ser cierta (una venta que se agotó en una hora, un jugador que ya estaba suspendido). Errores de noviembre de 2026 que esto evita: decir que una venta seguía "hasta mañana" cuando se había agotado en minutos, y no registrar que un jugador expulsado 20 días antes se perdía la final.

1. **Cada una de las Siete que se mantiene de la corrida anterior se vuelve a chequear**: una búsqueda dirigida por noticia ("<tema> agotadas", "<jugador> alta", "<jugador> suspendido", "<partido> horario"). Si cambió, se reescribe; si no se puede confirmar que sigue igual, se dice cómo estaba con fecha ("hasta el martes seguía…") o se saca.
2. **Lo que tiene plazo lleva `vence`** (fecha ISO en hoy.siete[]): ventas, ventanas de socios, inscripciones, "hasta agotar". El build falla si el plazo ya pasó o si el texto habla de un plazo sin `vence`. Una venta "hasta agotar" de la Conmebol o del club se considera agotada salvo que una fuente diga que sigue: nunca escribir "sigue la venta" sin haberlo confirmado en esta corrida.
3. **`data/plantel.json` es la memoria de bajas** (suspendidos, lesionados, altas, del Pincha y del rival que viene). Se lee antes de escribir sobre un jugador y se actualiza cuando cambia algo, con fuentes. El build falla si las Siete ponen "en duda" a alguien que figura "afuera", o dan por descartado o confirmado a alguien "en duda" sin actualizar el archivo. Antes de cada partido oficial, buscar "suspendidos Estudiantes <torneo>", acumulación de amarillas y expulsiones de partidos anteriores **del mismo torneo** (las sanciones de la Conmebol se cumplen en la Copa, aunque en el medio se juegue otro torneo). Si un jugador figura en duda hace más de una semana, buscar su situación de nuevo.
4. **Revisar vigencia**: `npm run cobertura` cruza las Siete y plantel.json con las notas que cuentan un cambio (agotadas, expulsado, suspendido, alta, lesión, horario) y lo muestra en "Revisar vigencia". Cada aviso se abre y se resuelve antes de publicar. También lista "Bajas o sanciones mencionadas": si alguna no está en plantel.json, agregarla.
5. **Un dato crítico con una sola fuente no se descarta sin buscarlo**: hacer al menos dos búsquedas dirigidas para confirmarlo (otro medio, el club, la crónica del partido donde pasó). Si se confirma, se publica; si no, no se publica y va **primero** en el resumen final, como pendiente para que lo confirme el dueño del sitio.
6. **Leer la nota completa**, no solo el título ni el resumen de Google: la fecha de la nota, y si el dato es de hoy o de una nota vieja reciclada.

## Búsqueda activa (obligatoria para las Siete)

La cobertura por RSS es el piso, no el techo. En cada corrida, además de `npm run cobertura`, hacer **al menos 6 búsquedas** (WebSearch, en la misma vuelta) sobre el **fútbol profesional**, con ángulos distintos: parte médico / lesionados, entrenamiento y probable equipo, declaraciones (Medina, jugadores, Verón), el rival que viene (lesiones, calendario, prensa de su país), socios / entradas / viaje, y mercado o calendario que viene (torneos, sedes, fixture). Sumar la prensa del país del rival cuando hay copa (ej. Brasil con Palmeiras).
Lo que sea nuevo y confirmado reemplaza a lo que ya se contó días anteriores.

## Primer paso: cobertura por RSS

Correr `npm run cobertura`. Junta en `cobertura/ultimas.json` todo lo publicado en las últimas 72 h por el feed del club, El Día, 0221, Punto Capital, Olé, Perfil, Clarín, La Nación, Infobae, Infocielo, Diario Hoy y Google Noticias (que suma TyC, ESPN, DSports, Minuto Uno, etc.), filtrado para Estudiantes de La Plata y sin duplicados. Suma una búsqueda aparte de entradas, plateas y socios, y al final muestra **Revisar vigencia** (ver Verificación).
- `[CLUB]` = publicación oficial: manda sobre todo lo demás.
- `[SOCIOS]` = entradas, ventanas, ranking, cuota: revisar primero.
- `confirman` = otros medios que contaron lo mismo (sirve como segunda fuente).
- Las notas del club traen `texto` (el cuerpo completo, desde la API de la web del club): leerlo ahí, no hace falta abrirlas.
- **Fecha comprobada (regla del 20/12/2026):** `npm run cobertura` abre cada nota de Google Noticias en el medio y usa la fecha que pone el medio; si tiene más de 72 h o no se puede leer, la descarta y la lista en "Notas de Google Noticias descartadas por fecha". Nada sin `fechaVerificada` se publica.
- Las de Google Noticias traen `sitio` (el dominio del medio). Su link de Google no se puede abrir ni decodificar desde acá (Google lo bloquea): para leer la nota y conseguir el link original, buscar el título con WebSearch limitado a ese dominio (`allowed_domains`). Si no aparece, se puede usar el link de Google, pero solo si otro medio confirma el dato.
- Abrir las notas relevantes (WebFetch) antes de usarlas: el título solo no alcanza.
- **Salud de las fuentes**: la cobertura avisa si un feed da error, responde vacío, si la API del club cayó al RSS o si un feed propio (club, 0221, El Día) lleva más de 36 h sin notas. Si aparece algún aviso, seguir con el resto, buscar en la web lo que falte y mencionarlo en el resumen final.

## Segundo paso: datos estructurados

Correr `npm run datos`. Trae de ESPN (API pública, no oficial) el último partido y los próximos de todas las competencias, ya en hora argentina, y la tabla de la zona de Estudiantes, que compara contra futbolargentino. Lo deja en `cobertura/datos.json` y muestra qué difiere de `data/home.json`.
- **Partidos**: cada partido de ESPN se compara con la página del club en futbolargentino. `✓ confirmado` = las dos fuentes coinciden en rival, día, hora y resultado: cuenta como dos fuentes. Si dice `solo ESPN` (futbolargentino no lista la Supercopa, por ejemplo) o hay diferencia, confirmar con el club o un medio antes de cambiar. Los nombres de torneo que da ESPN vienen en inglés: en `home.json` van los nuestros.
- **Tabla**: si ESPN y futbolargentino coinciden y `home.json` está desactualizada, `npm run datos -- --aplicar` escribe `tabla.filas`. `tabla.nombre`, `posiciones` y las traducciones siguen a mano. Si las fuentes no coinciden (suele pasar cuando una todavía no cargó un partido), no se toca y se anota en el resumen.
- Si una fuente falla, el script avisa y sigue: completar con la web como antes.

## Variedad de fuentes (obligatorio)

El sitio no puede parecer un rebote de un solo medio.
- En **"Notipinchas en los medios"** (`hoy.linea`): como máximo **3 ítems de la misma fuente** (el club cuenta como una fuente más).
- Si un hecho lo cuentan varios, elegir el medio que menos aparece ese día (`confirman` en la cobertura dice quién más lo publicó). Priorizar medios de La Plata: El Día, 0221, Infocielo, Punto Capital. Diario Hoy es de reserva: solo si no hay nada más.
- Linkear a la nota original del medio. Si el medio solo aparece por Google Noticias y no se encuentra la URL original, se puede usar el link de Google Noticias (redirige al medio cuando lo abre una persona); en `fuente` va el nombre del medio, nunca "Google Noticias".
- **El build lo controla:** falla si hay más de 3 ítems de la misma fuente en Notipinchas, más de 14 notas, o alguna sin fuente o sin url.
- Rotar entre días: si ayer dominó un medio, hoy darle lugar a otros.
- `npm run cobertura` imprime "Fuentes distintas" con el conteo por medio: usarlo para chequear.

## Fuentes

Orden de prioridad. Lo oficial manda; los medios sirven para confirmar y para llegar antes.

**Oficiales del club (se pueden leer automáticamente)**
- **Feed RSS de la web (empezar siempre por acá):** https://estudiantesdelaplata.com/feed/ — todas las publicaciones del club con fecha y hora, se actualiza en el momento.
- Web: https://estudiantesdelaplata.com/ — sobre todo la sección Entradas: https://estudiantesdelaplata.com/category/entradas/ (ventanas por ranking, precios, requisitos) y Socios.
- Asociarse: https://sumate.estudiantesdelaplata.com/

**Oficiales del club (no se pueden leer desde afuera: login o bloqueo a robots)**
- Canal de WhatsApp (oficial, ~102 mil seguidores): https://whatsapp.com/channel/0029Va6CN7H96H4KZqCeiF3e
- Facebook: https://www.facebook.com/EdelpOficial/ · TikTok: https://www.tiktok.com/@edelpoficial
- Instagram (verificada, ~552 mil seguidores): https://www.instagram.com/edelpoficial/
- X: https://x.com/EdelpOficial
Lo que el club publica en estas redes lo levantan rápido los medios de abajo: buscarlo por ahí y, si se puede, confirmarlo en la web del club.

**Competencias y entradas**
- CONMEBOL / ElevenTickets (Libertadores): https://libertadores.eleventickets.com/
- Liga Profesional / AFA para fixture y horarios oficiales.

**Medios (confirmación y velocidad)**
- La Plata: El Día (RSS propio de Estudiantes, que a veces se traba días enteros: por eso también se lee vía Google Noticias), 0221 (RSS propio), Punto Capital (RSS), Infocielo/Cielosports (se lee directo la sección infocielo.com/cielosports/estudiantes; si falla, vía Google Noticias por sitio) y Diario Hoy (vía Google Noticias por sitio; de reserva, solo si no hay nada más). cielosports.com bloquea el acceso automático y redirige a esa sección de Infocielo.
- Nacionales: La Nación / Canchallena, Olé, TyC Sports, ESPN, Infobae, 442 Perfil, El Gráfico.
- Tablas y números: futbolargentino.com, promediosinfo.com.

## Estadios de La Plata (no confundir)

- **El UNO** = Estadio Jorge Luis Hirschi, la cancha de Estudiantes (1 y 57). "El UNO" es solo este.
- **Estadio Único** = Estadio Único Diego Armando Maradona (antes "Ciudad de La Plata"), del gobierno provincial, en 25 y 32. Es neutral: ahí van finales, Selección, torneos de AFA (ej. la Recopa de Campeones). Nunca llamarlo "el UNO".
- Si una nota dice "Estadio Único", es el Maradona. En el sitio, nombrarlo "Estadio Único Diego Armando Maradona" (no se traduce).

## Para socios (prioridad alta)

Si hay una venta de entradas o un trámite de socios en curso, es lo primero que va en `hoy`:
qué ventana está abierta ahora, a qué puntajes le toca, hasta qué hora, dónde se compra y los requisitos clave.
Las ventanas que ya cerraron se sacan.

## Qué revisar en cada corrida

- **ultimo**: último partido oficial jugado (rival, goles, fecha, torneo, condición `local`/`visitante`/`neutral`). La mascota se calcula sola con los goles.
- **ultimo.goles** (goleadores de Estudiantes, se ven debajo del último resultado): `npm run datos` los muestra desde ESPN; si coinciden con lo que cuenta un medio o el club, `npm run datos -- --aplicar` los escribe (solo si el resultado está confirmado y ESPN lista todos los goles). Formato: `[{ "jugador": "Carrillo", "min": "55" }, { "jugador": "Villalba", "min": "68", "ec": true }]` (`ec` = en contra del rival, `pen` = de penal). Al cargar un partido nuevo en `ultimo`, sacar los goles del anterior.
- **proximos**: próximos partidos oficiales confirmados (máx. 4), ordenados por fecha. Sacar los ya jugados.
- **tabla** y **posiciones**: tabla del torneo en curso (zona de Estudiantes), puesto en la anual y en promedios. Si el torneo terminó, la tabla final con su nombre indicando que es final. `clasifican` según el formato vigente.
- **proximos[].destacado**: `true` en el partido más importante que viene (activa la cuenta regresiva arriba de todo). Uno solo; sacarlo cuando se juegue.
- **hoy**: titular + resumen (2 frases; no se muestra en la portada, queda en la página del día) + **Siete noticias** + Notipinchas. Orden de la portada: foto y titular → Siete noticias → link "Notipinchas en los medios ↓" → próximo partido, último resultado y cuenta regresiva → la canción (plegada) → socios → **Notipinchas en los medios** (las 6 más nuevas + "Ver las N notas") → partidos → tabla → El Club.
- **hoy.siete** ("Las 7 del Pincha", todos los días a las 7: EL bloque de la portada; va primero, debajo de la foto y el titular; todo lo demás es yapa): **exactamente 7**, numeradas por importancia para el hincha, de lo que pasó en cualquier medio o en el club, procesado y con palabras propias. Cada una: `tema` (slug estable, ver Rotación), `titulo` (corto, concreto: "Correa, en duda para la final") y `texto` (1–2 frases con la información completa, para que no haga falta hacer clic). **Sin fuente ni link** (eso va en Notipinchas). Mismas reglas de verificación que todo (dos fuentes para lo crítico; si algo está en duda, decirlo así). No repetir lo que ya muestra la franja de arriba (fecha y hora del próximo partido, último resultado, cuenta regresiva). Si hay venta de entradas o trámite de socios en curso, va primero. Lo que ya pasó o venció (un evento de anoche) se reemplaza.
  - **Cómo se ven** (automático, no se carga nada aparte): en la portada aparecen los 7 títulos y cada uno se abre al tocarlo. Sin rótulos (Nueva/Sigue…) ni botón de WhatsApp, y la placa para estados está pausada (pedido del dueño, 12/12/2026). Los títulos tienen que entenderse solos.
  - **Rotación (el build la controla y falla)**: que el visitante encuentre algo distinto cada vez que vuelve. Cada noticia lleva `tema`: un slug estable que es el mismo mientras sea la misma historia, aunque cambie el título (`"correa-lesion"`, `"hinchas-montevideo"`). Su **edad** es la cantidad de días seguidos que lleva en las Siete (hoy = día 1). **Baja un puesto por día**: puesto ≥ edad (día 1, cualquier puesto; día 2, del 2 al 7; … día 7, solo el 7) y **al 8.º día sale, aunque siga vigente**. Excepción: lo que tiene `vence` (venta de entradas, ventana de socios) puede ir arriba mientras dure, pero el tope de 7 días vale igual. Una noticia que salió **puede volver** después de al menos 2 días afuera (arranca de nuevo como día 1), o antes solo si hay un hecho nuevo confirmado: se pone `novedad` con ese hecho en una frase ("Correa recibió el alta"), que reinicia la edad; la misma novedad no sirve dos veces. Reescribir el título no es novedad. Si al bajar o sacar noticias faltan para llegar a 7, se buscan temas nuevos (búsqueda activa): nunca se rellena estirando una vieja.
  - **Otros deportes e inferiores** (básquet, vóley, hockey, fútbol femenino, Reserva, juveniles, etc.): **como máximo 1 por día, solo si no hay suficientes noticias del fútbol profesional**, y **una sola vez**: nunca la misma noticia dos días (ni seguidos ni salteados). El título empieza con el deporte o la división ("Básquet: …"). Antes de recurrir a una, hacer la búsqueda activa de arriba. El build lo controla y falla.
  - Una noticia del fútbol profesional puede seguir si hay **un dato nuevo**; si no cambió nada, darle el lugar a algo nuevo.
- **hoy.linea** ("Notipinchas en los medios": en la portada, las 6 más nuevas; en `/notipinchas/`, todas, agrupadas por día y con la hora): las notas de los medios y del club de las **últimas 72 h**, de la más nueva a la más vieja, **8 a 14**. Cada una: `hora` (hora real de la publicación, en hora argentina; si el medio no publica la hora, poner `T00:00:00-03:00`), `texto` (una frase propia que resuma la nota), `fuente` ("Club" si es oficial, si no el medio) y `url` (la nota original). En la portada no se muestra la hora; en `/notipinchas/` sí (salvo `T00:00`), así que tiene que ser la real. Puede contar lo mismo que una de las Siete: acá el hincha va a la fuente.
- **club**: socios y balance solo si hay un dato oficial nuevo. Campaña de socios: mantener el link. No publicar cuotas ni precios: para eso está el link del club. La cita de Verón y el bloque "mística" no se tocan: es el tono del sitio (apoyar al club, no obtener beneficios).
- **Sección Mundo** (`data/mundo.json` + `data/i18n/mundo.<idioma>.json`): revisar una vez por semana o cuando haya novedad. Filiales nuevas en https://estudiantesdelaplata.com/filiales/, y la situación rumbo al Mundial de Clubes 2029 (ranking CONMEBOL, clasificación). Después de la final del 28/11, actualizar la nota y el bloque del Mundial según el resultado.
- **hoy.foto** (foto principal, con el titular encima): solo del banco `imagenes/`, y **nunca una foto que el club publicó hace menos de 7 días** (exclusividad del club: no usarlas a la par; el build lo controla y falla) (ver `imagenes/README.md`). Cambiarla cuando cambia el tema del día por una que lo acompañe (partido, festejo, entrenamiento, hinchada, el UNO). **Que vaya rotando: no siempre, pero de vez en cuando sí.** La misma foto puede quedar como máximo **2 días seguidos**; al 3.º día hay que poner otra, y **no se puede volver a una foto usada en los últimos 14 días** (el build controla las dos cosas y falla). Con un tema fuerte que dura (la previa de una final), ir alternando fotos que lo acompañen. Si ninguna corresponde, dejar una neutra (hinchada, estadio): nunca una que diga otra cosa (festejo tras una derrota, un jugador lesionado como si jugara). Para cambiarla: sumar `"hoy"` a sus `usos` (y sacarlo de la anterior) en `imagenes/indice.json`, ajustar `foco` si hace falta, correr `npm run imagenes` y actualizar `id` + `alt` en `home.json` y el `alt` en las 4 traducciones. Revisar el recorte 16:9 antes de publicar.
- **Fotos nuevas del club**: en la primera corrida después de cada partido (y si no, una vez por semana) correr `npm run fotos`: trae al banco las fotos de la web del club con al menos 7 días de publicadas (nunca las de la última semana), sin publicarlas. La foto del último partido llega recién a la semana: hasta entonces, usar una anterior que acompañe el tema. Mirar las nuevas antes de elegir (algunas son conferencias o capturas de video).
- **club.campania.foto**: no se toca salvo pedido del dueño del sitio.
- **video** (canción destacada en Hoy): no se toca. Lo maneja el dueño del sitio. Si viene `vertical: null`, dejarlo así.
- **actualizado**: fecha y hora de la corrida.

## Traducciones

Después de cambiar `data/home.json`, actualizar `data/i18n/home.en.json`, `home.pt.json`, `home.zh.json` y `home.hi.json` con **las mismas posiciones de arrays**.
Solo campos de texto: `hoy` (incluidos `hoy.siete[].titulo/texto`, `hoy.linea[].texto` y `hoy.foto.alt`), `instancia` de cada partido, `ultimo.torneo`, `posiciones[].tabla/detalle`, `tabla.nombre`, textos de `club`.

- Inglés británico de fútbol (matchday, fixture, home/away). Portugués de Brasil (rodada, mandante).
- Chino simplificado (zh-CN), registro de prensa deportiva. Clubes y jugadores en letras latinas, salvo nombres ya establecidos (帕尔梅拉斯 la primera vez, con "(Palmeiras)").
- Hindi (hi-IN) en devanagari, registro de prensa deportiva; términos de fútbol como se usan en India (फ़ाइनल, राउंड, अंक). Clubes y jugadores en letras latinas.
- **No se traducen**: Pincha, Pincharrata, el UNO, nombres de torneos (Torneo Clausura, Copa Libertadores, Supercopa Argentina), clubes y estadios.
- Números en formato de cada idioma (63,002 en inglés; 63.002 en portugués). Montos en pesos como `ARS`.

## Cierre

1. `npm run archivar`: guarda el día en `data/dias/AAAA-MM-DD.json` (suma lo nuevo de "Lo último", no borra nada; guarda también la foto de Hoy). Lo de ayer va solo al archivo de ayer. Al final corre `npm run imagenes`, que genera las versiones de las fotos y la **imagen para compartir del día** (`imagenes/web/og/AAAA-MM-DD.jpg`, la que muestra WhatsApp). Si dice que falló, instalar Pillow (`pip install -U pillow --break-system-packages`) y volver a correrlo.
2. `npm run build`: tiene que terminar sin errores y **sin avisos de "sin traducir"**. Si falla, corregir; si no se puede, no publicar.
3. Commit en `main` (incluye `data/dias/`) con mensaje `Actualización AAAA-MM-DD HH:MM: <qué cambió>` y push. Cloudflare Pages publica solo.
4. Cuando el sitio ya muestre lo nuevo, correr `npm run indexnow` para avisar a Bing y otros buscadores (si falla, seguir: no es bloqueante).
5. Resumen final corto: qué cambió, fuentes usadas y cualquier dato dudoso que se dejó sin tocar.

## Páginas de partido

`/partido/AAAA-MM-DD-rival/` se generan solas desde `proximos`, `ultimo` y el `ultimo` de cada día del historial: no hay que crear nada. La URL es la misma antes (previa + en vivo) y después (resultado y goles), así que **no cambiar la fecha ni el nombre del rival** de un partido ya publicado salvo que estén mal: cambiar cualquiera de los dos cambia la URL. Cargar `goles` en `ultimo` apenas termina el partido: es lo que muestra la página como resultado.
