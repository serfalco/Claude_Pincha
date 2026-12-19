// Textos fijos de la interfaz en español (idioma base). Cada idioma nuevo copia estas claves.
export default {
  lang: 'es',
  locale: 'es-AR',
  ogLocale: 'es_AR',
  etiqueta: 'ES',
  nombreIdioma: 'Español',
  // La marca primero: "el pincha hoy" es la búsqueda que más trae y el sitio no salía 1.º.
  title: 'El Pincha Hoy: cómo está hoy Estudiantes y sus 7 noticias',
  descripcion:
    'Las 7 noticias del Pincha, todos los días y para todo el mundo, sin buscar en mil diarios: cómo está hoy Estudiantes de La Plata, en un minuto y en 3 idiomas.',
  // Descripción de la portada con el dato del día (se rehace en cada build).
  // Descripción de la portada con el dato del día (se rehace en cada build). Corta: Google muestra ~155 caracteres.
  descripcionHoy: ({ proximo, ultimo }, f) => {
    const partes = [];
    if (proximo) partes.push(`Cómo va el Pincha hoy: vs ${proximo.rival}, ${proximo.instancia ? `${proximo.instancia} ` : ''}${proximo.torneo.replace('Copa ', '')}, ${f.corta(proximo.fecha)} ${f.hora(proximo.fecha).replace(':00 h', ' h')}.`);
    else partes.push('Cómo va el Pincha hoy.');
    if (ultimo) {
      const r = ultimo.golesPropios > ultimo.golesRival ? 'ganó' : ultimo.golesPropios < ultimo.golesRival ? 'perdió' : 'empató';
      partes.push(`Último: ${r} ${ultimo.golesPropios}-${ultimo.golesRival} ${r === 'ganó' ? 'a' : 'con'} ${ultimo.rival}.`);
    }
    partes.push('Las últimas 7 noticias.');
    return partes.join(' ');
  },
  saltar: 'Saltar al contenido',
  inicio: 'inicio',
  secciones: 'Secciones',
  idiomas: 'Idioma',
  menu: { hoy: 'Hoy', partidos: 'Partidos', tabla: 'Tabla', noticias: 'Noticias', club: 'Club' },
  lineaTitulo: 'Notipinchas en los medios',
  notipinchas: { title: 'Notipinchas en los medios · El Pincha Hoy', descripcion: 'Las notas sobre Estudiantes de La Plata de los últimos días, en el club y en los medios, con link a cada fuente.', lede: 'Lo que publicaron el club y los medios sobre el Pincha en los últimos tres días, de lo más nuevo a lo más viejo. Cada nota lleva a su fuente.', actualizado: 'Actualizado', verTodas: (n) => `Ver las ${n} notas`, volver: 'Volver a la portada', sinHora: 'sin hora' },
  siete: "Las 7 del Pincha",
  sieteMarca: 'El Pincha Hoy',
  sieteLema: 'Lo importante del Pincha, sin buscar en mil diarios.',
  // Portada: "Las 7 del Pincha" (plegable). Ver src/components/hoy.mjs.
  sieteMarcaPortada: "Todos los días a las 7",
  sieteLemaPortada: "Tocá cada una para leerla.",
  sieteManana: "Mañana a las 7, otras 7.",
  foto: 'Foto',
  gol: { ec: 'e/c', pen: 'p' },
  hoyCorto: 'Hoy',
  ayer: 'Ayer',
  video: { kicker: 'La canción', verEnInstagram: 'Ver en Instagram', verEnYoutube: 'Ver en YouTube' },
  cuenta: { faltan: (n) => `Faltan ${n} días`, hoy: '¡Es hoy!', manana: 'Es mañana' },
  vivo: {
    kicker: 'En vivo', etiqueta: 'EN VIVO', final: 'Terminó', entretiempo: 'Entretiempo',
    pen: '(p)', ec: '(ec)', penales: 'Penales {l}-{v}',
    titular: { gana: 'El Pincha gana', empata: 'Empata el Pincha', pierde: 'El Pincha pierde', fin_gana: '¡Ganó el Pincha!', fin_empata: 'Terminó empatado', fin_pierde: 'Perdió el Pincha' },
    ev: { golPropio: 'Gol del Pincha', golRival: 'Gol de {r}', amarilla: 'Amarilla para {j}', roja: 'Roja para {j}', cambio: 'Entra {j}, sale {s}', inicio: 'Arrancó el partido', entretiempo: 'Entretiempo', segundo: 'Arrancó el segundo tiempo' },
    nota: 'Se actualiza solo · datos con hasta 1 minuto de demora · fuente: ESPN',
  },
  proximo: 'Próximo partido',
  proximos: 'Próximos partidos',
  ultimo: 'Último resultado',
  vs: 'vs',
  condicion: { local: 'Local', visitante: 'Visitante', neutral: 'Cancha neutral' },
  estados: {
    goleamos: 'Goleamos', ganamos: 'Ganamos', empatamos: 'Empatamos', perdimos: 'Perdimos', golearon: 'Nos golearon',
  },
  posiciones: 'Posiciones',
  tabla: {
    ver: () => 'Ver tabla completa',
    ocultar: 'Ocultar tabla',
    equipo: 'Equipo', pj: 'PJ', pjLargo: 'Partidos jugados', dg: 'DG', dgLargo: 'Diferencia de gol', pts: 'Pts', ptsLargo: 'Puntos',
    clasifican: (n) => `Los primeros ${n} pasan a octavos de final.`,
  },
  noticias: 'Noticias',
  club: 'El club',
  socios: 'Socios',
  balance: 'Último balance',
  fuente: 'Fuente',
  campania: { cerrar: 'Cerrar', metaCorta: 'meta', pasos: 'Cómo asociarte', beneficios: 'Qué te da', compartir: 'Mandáselo a un pincha', ver: '¿Cómo me asocio?', aviso: '', ctaGrande: 'Asociate ahora', meta: (n) => `Meta: ${n}`, cta: 'Asociate', info: 'Más info' },
  partido: {
    tituloPrevia: (n, torneo, cuando) => `${n} en vivo: ${torneo}, ${cuando}`,
    tituloJugado: (marcador, torneo) => `${marcador}: resultado y goles · ${torneo}`,
    descPrevia: (n, torneo, larga, hora, estadio) => `${n} por ${torneo}: ${larga} a las ${hora} (hora argentina)${estadio ? ` en ${estadio}` : ''}. Seguilo en vivo y con las últimas noticias del Pincha.`,
    descJugado: (n, torneo, larga, estado, marcador, goles) => `${n} por ${torneo}, ${larga}: ${estado.toLowerCase()}, ${marcador}.${goles ? ` Goles: ${goles}.` : ''}`,
    horaArg: 'hora argentina', final: 'Resultado final', goles: 'Goles', volver: 'Volver a la portada', cronica: 'Lo que pasó ese día',
    enVivo: 'Seguilo en vivo acá: el marcador se actualiza solo mientras se juega.',
  },
  dia: {
    kicker: 'El día del Pincha',
    title: (fecha) => `Estudiantes de La Plata, ${fecha}: lo que pasó · El Pincha Hoy`,
    descripcion: (fecha) => `Lo que pasó con Estudiantes de La Plata el ${fecha}: partidos, club, socios y noticias, en un resumen.`,
    tituloSiete: (fecha) => `Las 7 noticias del Pincha del ${fecha} · Estudiantes de La Plata · El Pincha Hoy`,
    descripcionSiete: (fecha) => `Las 7 noticias de Estudiantes de La Plata del ${fecha} y todo lo que publicaron los medios ese día.`,
    sinTitular: 'Lo que pasó',
    ultimoResultado: 'Último resultado',
    anterior: 'Día anterior',
    siguiente: 'Día siguiente',
    todos: 'Todos los días',
    verDia: 'Ver toda la info',
  },
  dias: {
    title: 'Historial día por día · El Pincha Hoy',
    descripcion: 'Todo lo que pasó con Estudiantes de La Plata, día por día.',
    titulo: 'Día por día',
    hechos: (n) => `${n} ${n === 1 ? 'hecho' : 'hechos'}`,
  },
  mapa: { boton: "Soy pincha desde {c}", cuenta: "Pinchas en el mapa: {n} · Países: {p}", gracias: "¡Ya estás en el mapa! Gracias por sumarte.", nota: "Sumamos solo tu ciudad: sin nombre, sin mail, sin cuenta." },
  mundo: {
    menu: 'Mundo',
    title: 'El campeón del mundo y sus hinchas por el mundo · El Pincha Hoy',
    descripcion: 'Las filiales de Estudiantes de La Plata en el mundo, cómo armar una y el sueño del Mundial de Clubes 2029.',
    kicker: 'Pinchas en el mundo',
    encontrar: 'Encontrá tu filial',
    filialesFuera: 'Filiales en el mundo',
    filialesArg: (n) => `${n} filiales en la Argentina`,
    escribir: 'Escribir',
    contacto: 'Contacto',
    todas: 'Ver todas en la web del club',
  },
  nosotros: {
    menu: 'Quiénes somos',
    title: 'Quiénes somos · El Pincha Hoy',
    descripcion: 'Qué es El Pincha Hoy, cómo se arma cada edición y de dónde sale la información sobre Estudiantes de La Plata.',
    h1: 'Quiénes somos',
    lede: 'El Pincha Hoy es un sitio de hinchas de Estudiantes de La Plata para hinchas de todo el mundo. Responde una sola pregunta: ¿cómo está hoy el Pincha?',
    bloques: [
      { titulo: 'Qué publicamos', parrafos: [
        'Todos los días a las 7 (hora argentina): las 7 noticias más importantes del Pincha, el último resultado, el próximo partido y la tabla, en español, inglés y portugués.',
        'Solo entra fútbol de Estudiantes (plantel profesional, partidos, mercado de pases, lesiones) e información institucional y de socios.',
      ] },
      { titulo: 'Cómo se arma cada edición', parrafos: [
        'Cada edición se arma automáticamente a partir de lo que publican el club y los medios deportivos. En Notipinchas cada nota lleva el link a su fuente original.',
        'Los títulos dicen el dato (quién, qué, cuál fue el resultado), sin intriga. No agregamos nombres, cifras ni fechas que no estén en las fuentes. Cada día queda guardado en el archivo, con su fecha.',
      ] },
      { titulo: 'Correcciones', parrafos: ['Si encontrás un error, avisanos por X en @ElPinchaHoy y lo corregimos.'] },
      { titulo: 'Independencia', parrafos: ['Somos un sitio de hinchas, sin relación oficial con el Club Estudiantes de La Plata.'] },
    ],
    volver: 'Volver a la portada',
  },
  footer: {
    hinchas: 'Sitio de hinchas, sin relación oficial con el Club Estudiantes de La Plata.',
    simulado: 'Datos de ejemplo: el sitio está en construcción.',
    traduccion: '',
  },
};
