/* Reaviva — mensajes preescritos del administrador.
 *
 * 23 plantillas aprobadas por Georges (30 nov 2026): 8 generales +
 * 8 de México/Colombia + 7 de Venezuela/Argentina.
 * Textos tomados verbatim de ~/workspace/reaviva-app/admin-mensajes-preescritos.md.
 * Tono psicológico y cálido, forma "usted". Solo el admin las modifica
 * (endpoint PUT /api/admin/message-templates/:id, requireAdmin).
 *
 * Fechas:
 *   - month/day fijos para las fechas exactas.
 *   - day_rule para las fechas móviles: 'second-sunday-may',
 *     'third-sunday-june', 'third-saturday-september',
 *     'third-sunday-october' (ver api/admin-reminders.js).
 * country = null → mensaje general (todos los países).
 */
"use strict";

const TEMPLATES = [
  {
    occasion_key: "ano-nuevo",
    occasion: "Año Nuevo",
    country: null,
    month: 1, day: 1, day_rule: null,
    subject: "¡Feliz Año Nuevo! 💛 — Reaviva tu Fe",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Al comenzar este nuevo año, queremos recordarle algo importante: lo que dolió no tiene que definir lo que viene. Cada día es una oportunidad para soltar lo que pesa y abrazar la paz que merece.

Que este año le traiga calma, amor propio y la fuerza para seguir sanando. Su corazón sana un poco más cada día que sigue aquí.

¡Feliz Año Nuevo!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "amor-amistad",
    occasion: "Día del Amor y la Amistad",
    country: null,
    month: 2, day: 14, day_rule: null,
    subject: "Feliz Día del Amor y la Amistad 💛",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy celebramos el amor y la amistad, y queremos recordarle que el amor más importante es el que usted se tiene a sí mismo. Sanar también es una forma de amar: poner límites, soltar lo que duele y elegir su paz.

Gracias por ser parte de esta comunidad.

¡Feliz Día del Amor y la Amistad!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "dia-mujer",
    occasion: "Día Internacional de la Mujer",
    country: null,
    month: 3, day: 8, day_rule: null,
    subject: "Feliz Día Internacional de la Mujer 💛",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy honramos la fuerza de cada mujer: la que ama, la que sostiene, la que se levanta después de cada caída. Usted merece un amor que la cuide, no que la hiera; una paz que la abrace, no que la exija.

Que este día le recuerde lo valiosa que es.

¡Feliz Día Internacional de la Mujer!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "dia-felicidad",
    occasion: "Día Internacional de la Felicidad",
    country: null,
    month: 3, day: 20, day_rule: null,
    subject: "Feliz Día Internacional de la Felicidad 💛",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy es el Día Internacional de la Felicidad, y queremos recordarle que la felicidad no es no tener dolor: es aprender a vivir en paz con uno mismo. Pequeños pasos, todos los días.

Su corazón sana un poco más cada día que sigue aquí.

¡Feliz Día de la Felicidad!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "dia-madre",
    occasion: "Día de la Madre",
    country: null,
    month: null, day: null, day_rule: "second-sunday-may",
    subject: "Feliz Día de la Madre 💛",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy celebramos a las madres: las que dieron todo, incluso cuando nadie lo notó. Si usted es madre, gracias por su fuerza; si piensa en la suya, que este día le traiga un recuerdo bonito.

Merece amor, descanso y paz.

¡Feliz Día de la Madre!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "dia-padre",
    occasion: "Día del Padre",
    country: null,
    month: null, day: null, day_rule: "third-sunday-june",
    subject: "Feliz Día del Padre 💛",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy celebramos a los padres: los que sostienen con su ejemplo y su esfuerzo. Si usted es padre, gracias por su entrega; si piensa en el suyo, que este día le traiga un recuerdo bonito.

Merece respeto, cariño y paz.

¡Feliz Día del Padre!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "dia-salud-mental",
    occasion: "Día Mundial de la Salud Mental",
    country: null,
    month: 10, day: 10, day_rule: null,
    subject: "Día Mundial de la Salud Mental 💛",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy es el Día Mundial de la Salud Mental, y queremos decirle algo que quizás nadie le ha dicho: pedir ayuda no es debilidad, es valentía. Su mente y su corazón merecen el mismo cuidado que su cuerpo.

Estamos aquí, paso a paso, en su camino de sanación.

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "navidad",
    occasion: "Navidad",
    country: null,
    month: 12, day: 25, day_rule: null,
    subject: "¡Feliz Navidad! 💛",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

En esta Navidad, queremos desearle algo más valioso que cualquier regalo: paz en su corazón. Si este año dolió, sepa que sanar no es olvidar, es seguir adelante con amor propio.

Que estas fiestas le traigan calma, cercanía y esperanza.

¡Feliz Navidad!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "mx-independencia",
    occasion: "Día de la Independencia",
    country: "México",
    month: 9, day: 16, day_rule: null,
    subject: "¡Feliz Día de la Independencia de México! 🇲🇽",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy México celebra su libertad, y queremos recordarle que usted también puede ser libre: libre de lo que dolió, libre de lo que ya no le hace bien. Sanar es también una independencia: elegir su paz por encima de su pasado.

¡Feliz Día de la Independencia!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "mx-dia-muertos",
    occasion: "Día de Muertos",
    country: "México",
    month: 11, day: 2, day_rule: null,
    subject: "Día de Muertos — honramos a quienes ya no están 💛",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy honramos a quienes ya no están, pero viven en nuestra memoria. Extrañar no es no haber sanado: es amar a alguien que ya no podemos abrazar.

Que este día le traiga un recuerdo bonito y la calma de saber que el amor no muere.

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "mx-dia-madre",
    occasion: "Día de la Madre",
    country: "México",
    month: 5, day: 10, day_rule: null,
    subject: "Feliz Día de la Madre — México 💛",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy México celebra a las madres: las que dieron todo, incluso cuando nadie lo notó. Si usted es madre, gracias por su fuerza; si piensa en la suya, que este día le traiga un recuerdo bonito.

Merece amor, descanso y paz.

¡Feliz Día de la Madre!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "mx-revolucion",
    occasion: "Día de la Revolución",
    country: "México",
    month: 11, day: 20, day_rule: null,
    subject: "Día de la Revolución — México 💛",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy México recuerda que los grandes cambios empiezan con valentía. Su propio cambio también: soltar, perdonar, empezar de nuevo.

Cada paso que da hacia su paz es su propia revolución.

¡Feliz Día de la Revolución!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "co-independencia",
    occasion: "Día de la Independencia",
    country: "Colombia",
    month: 7, day: 20, day_rule: null,
    subject: "¡Feliz Día de la Independencia de Colombia! 🇨🇴",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy Colombia celebra el día en que decidió ser libre. Usted también puede decidirlo cada día: soltar lo que pesa, poner límites, elegir su paz.

¡Feliz Día de la Independencia!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "co-amor-amistad",
    occasion: "Día del Amor y la Amistad",
    country: "Colombia",
    month: null, day: null, day_rule: "third-saturday-september",
    subject: "Feliz Día del Amor y la Amistad — Colombia 💛",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy Colombia celebra el amor y la amistad, y queremos recordarle que el amor más importante es el que usted se tiene a sí mismo. Sanar también es una forma de amar: poner límites, soltar lo que duele y elegir su paz.

Gracias por ser parte de esta comunidad.

¡Feliz Día del Amor y la Amistad!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "co-velitas",
    occasion: "Día de las Velitas",
    country: "Colombia",
    month: 12, day: 7, day_rule: null,
    subject: "¡Feliz Día de las Velitas! 🕯️",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy Colombia enciende sus velitas y pide un deseo. Que su deseo sea paz: paz en su corazón, calma en su casa, y la fuerza para seguir sanando.

Que cada luz le recuerde que siempre hay una esperanza.

¡Feliz Día de las Velitas!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "co-boyaca",
    occasion: "Batalla de Boyacá",
    country: "Colombia",
    month: 8, day: 7, day_rule: null,
    subject: "7 de agosto — Batalla de Boyacá 🇨🇴",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy Colombia recuerda la Batalla de Boyacá, el día en que su libertad se selló. Las batallas más duras también se ganan por dentro: cada vez que usted elige su paz, gana.

¡Feliz 7 de agosto!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "ve-independencia",
    occasion: "Día de la Independencia",
    country: "Venezuela",
    month: 7, day: 5, day_rule: null,
    subject: "¡Feliz Día de la Independencia de Venezuela! 🇻🇪",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy Venezuela recuerda el 5 de julio de 1811, cuando firmó su independencia. La libertad también se firma por dentro: cada vez que usted suelta lo que duele y elige su paz.

¡Feliz Día de la Independencia!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "ve-carabobo",
    occasion: "Batalla de Carabobo",
    country: "Venezuela",
    month: 6, day: 24, day_rule: null,
    subject: "24 de junio — Batalla de Carabobo 🇻🇪",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy Venezuela recuerda Carabobo, la batalla que selló su libertad. Usted también libra batallas todos los días, y cada día que sigue aquí, ya está ganando.

¡Feliz 24 de junio!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "ve-resistencia-indigena",
    occasion: "Día de la Resistencia Indígena",
    country: "Venezuela",
    month: 10, day: 12, day_rule: null,
    subject: "Día de la Resistencia Indígena 💛",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy honramos nuestras raíces: la fuerza de quienes vinieron antes que nosotros. Sanar también es honrar de dónde venimos y elegir hacia dónde vamos.

Que este día le recuerde lo fuerte que es su historia.

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "ar-independencia",
    occasion: "Día de la Independencia",
    country: "Argentina",
    month: 7, day: 9, day_rule: null,
    subject: "¡Feliz Día de la Independencia de Argentina! 🇦🇷",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy Argentina recuerda el 9 de julio de 1816, cuando en Tucumán se declaró la independencia. La libertad también se declara por dentro: cada vez que usted suelta lo que duele y elige su paz.

¡Feliz Día de la Independencia!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "ar-dia-amigo",
    occasion: "Día del Amigo",
    country: "Argentina",
    month: 7, day: 20, day_rule: null,
    subject: "¡Feliz Día del Amigo! 💛",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy Argentina celebra el Día del Amigo, y queremos decirle algo: un amigo de verdad no es el que siempre está de acuerdo, es el que se queda cuando duele.

Gracias por ser parte de esta comunidad, donde nadie sana solo.

¡Feliz Día del Amigo!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "ar-dia-madre",
    occasion: "Día de la Madre",
    country: "Argentina",
    month: null, day: null, day_rule: "third-sunday-october",
    subject: "Feliz Día de la Madre — Argentina 💛",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy celebramos a las madres: las que dieron todo, incluso cuando nadie lo notó. Si usted es madre, gracias por su fuerza; si piensa en la suya, que este día le traiga un recuerdo bonito.

Merece amor, descanso y paz.

¡Feliz Día de la Madre!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
  {
    occasion_key: "ar-revolucion-mayo",
    occasion: "Revolución de Mayo",
    country: "Argentina",
    month: 5, day: 25, day_rule: null,
    subject: "25 de mayo — Revolución de Mayo 🇦🇷",
    body: `Un cordial saludo de parte de Reaviva tu Fe.

Hoy Argentina recuerda la Revolución de Mayo, cuando todo empezó a cambiar. Su cambio también puede empezar hoy: un paso, una decisión, un día a la vez.

¡Feliz 25 de mayo!

Con cariño,
El equipo de Reaviva tu Fe`,
  },
];

module.exports = { TEMPLATES };
