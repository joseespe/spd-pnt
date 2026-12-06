// Contenido tomado del PNT de SPD del CACOF, edición 6 (noviembre 2026).
// Si el PNT cambia, lo que hay que revisar está aquí y en los modelos de impresion.js.

export const EDICION_PNT = 'PNT SPD CACOF · edición 6 (noviembre 2026)';

// Punto 4: criterios de inclusión
export const CRITERIOS = [
  { id: 'incumplimiento', t: 'Posible incumplimiento terapéutico por sus características personales (polimedicado, persona mayor con problemas de organización, vive sola sin persona de referencia…), detectado por el médico, el farmacéutico o el propio paciente.' },
  { id: 'programa', t: 'Incluido en un programa concertado con las Administraciones Sanitarias (Ley de Dependencia, Asuntos Sociales, Ayuntamientos…).' },
  { id: 'discapacidad', t: 'Persona discapacitada o con autonomía reducida para administrarse la medicación.' },
];

// Anexo K: formas farmacéuticas. acond = sugerencia inicial; decide siempre el farmacéutico.
export const FORMAS = [
  { n: 'Comprimido', acond: 'si' },
  { n: 'Comprimido de liberación gradual', acond: 'si' },
  { n: 'Cápsula', acond: 'si' },
  { n: 'Cápsula de liberación retardada', acond: 'si' },
  { n: 'Gragea', acond: 'si' },
  { n: 'Gragea retardada', acond: 'si' },
  { n: 'Píldora', acond: 'si' },
  { n: 'Comprimido de disolución oral', acond: 'no', nota: 'Solo se puede emblistar en su envase primario recortado, si cabe en el alvéolo y conservando la pestaña de apertura.' },
  { n: 'Comprimido dispersable', acond: 'no', nota: 'Friable: solo en su envase primario, sin desemblistar.' },
  { n: 'Comprimido efervescente', acond: 'no', nota: 'Friable: solo en su envase primario, sin desemblistar.' },
  { n: 'Comprimido masticable', acond: 'no' },
  { n: 'Comprimido sublingual', acond: 'no', nota: 'Friable: solo en su envase primario, sin desemblistar.' },
  { n: 'Liotab', acond: 'no' },
  { n: 'Granulado', acond: 'no' },
  { n: 'Polvo o sobre', acond: 'no' },
  { n: 'Jarabe', acond: 'no' },
  { n: 'Gotas', acond: 'no' },
  { n: 'Pomada o crema', acond: 'no' },
  { n: 'Aerosol o inhalador', acond: 'no' },
  { n: 'Óvulo o supositorio', acond: 'no' },
  { n: 'Parche transcutáneo', acond: 'no' },
  { n: 'Inyectable', acond: 'no' },
  { n: 'Otra', acond: 'no' },
];

// Motivos habituales para no acondicionar (entrevista inicial y anexo K)
export const MOTIVOS_NO = [
  'Forma farmacéutica no acondicionable (anexo K)',
  'Termolábil (conservación en nevera, 2-8 ºC)',
  'Inestable fuera del envase: sensible a la luz, al calor o a la humedad',
  'Citotóxico, hormona u otro de alto riesgo de contaminación cruzada',
  'Se toma a demanda o con horario irregular',
  'Tratamiento de corta duración',
  'Tamaño: no cabe en el alvéolo',
  'Medicamento controlado que no debe manipularse',
  'No es un medicamento autorizado (suplemento, producto no autorizado)',
  'Otro motivo',
];

// Medidas de precaución que el PNT pide considerar antes de entregar un medicamento en SPD
export const PRECAUCIONES = [
  { id: 'primario', t: 'Mantener en su envase primario (sin desemblistar)', corto: 'En su blíster recortado' },
  { id: 'desecante', t: 'Insertar un desecante en el alvéolo (higroscópico)', corto: 'Con desecante' },
  { id: 'equipo', t: 'Usar un equipo específico (muy activo, tóxico o sensibilizante)', corto: 'Equipo específico' },
  { id: 'solo', t: 'Envasar solo, en compartimento individual', corto: 'En alvéolo aparte' },
  { id: 'cruzada', t: 'Riesgo de contaminación cruzada (antibiótico, hormona…): preparar en último lugar y con guantes nuevos', corto: 'Preparar el último' },
];

// Revisión del tratamiento: incidencias que hay que buscar
export const TIPOS_INCIDENCIA = [
  'Duplicidad de tratamientos',
  'Dosificación incorrecta',
  'Forma farmacéutica o manipulación (dividir, triturar)',
  'Interacción con medicamentos, alimentos u otras sustancias',
  'Intervalo de administración o duración incorrectos',
  'Contraindicación en enfermedad crónica',
  'Cambio de tratamiento',
  'Uso incorrecto del dispositivo',
  'Otra',
];

// Preparación de la medicación y elaboración del SPD: pasos que el elaborador confirma antes de firmar
export const PASOS_PREPARACION = [
  { id: 'zona', t: 'Zona de trabajo limpia y con lo justo: la hoja de trabajo, la medicación de este paciente, el dispositivo, las etiquetas y el material.' },
  { id: 'anverso', t: 'Etiqueta del anverso colocada antes de empezar el llenado.' },
  { id: 'llenado', t: 'Llenado medicamento a medicamento y por días (en horizontal), comprobando cada uno al terminar. Sin interrupciones.' },
  { id: 'recuento', t: 'Recuento de unidades antes de cerrar: coincide con la hoja de trabajo.' },
  { id: 'cierre', t: 'Dispositivo cerrado o sellado según el fabricante, sin condensación ni perforaciones en ningún alvéolo.' },
  { id: 'reverso', t: 'Nuevo recuento por alvéolo tras el cierre y etiqueta del reverso colocada.' },
  { id: 'restos', t: 'No se guardan mitades sobrantes; restos y material sobrante retirados (SIGRE).' },
];

// Anexo F: control de verificación (APTO / NO APTO)
export const VERIFICACION = [
  { grupo: '1. Aspecto', id: 'aspecto', t: 'Alteraciones que hagan sospechar que la integridad del dispositivo está dañada (rotura, cartón arrugado, fallos en el cierre, etc.)' },
  { grupo: '2. Contenido', id: 'contenido', t: '¿Coincide contenido y etiquetas?' },
  { grupo: '2. Contenido', id: 'etiqueta', t: '¿Coincide etiqueta y hoja de trabajo a fecha actual?' },
  { grupo: '2. Contenido', id: 'mensajes', t: '¿Constan los mensajes de seguridad?' },
  { grupo: '3. Acabado', id: 'acabado', t: 'Verificar lote y caducidad de cada medicamento y compararlo con la fecha de caducidad que aparece en el dispositivo SPD' },
];

// Caducidad: análisis de riesgo obligatorio para preparar más de dos dispositivos
export const MAX_DISPOSITIVOS = 2;
export const ANALISIS_RIESGO = [
  'La normativa vigente y los criterios de la administración sanitaria competente',
  'La información del medicamento en la ficha técnica o del fabricante',
  'Otros datos de estabilidad de fuentes reputadas',
  'Las características del medicamento',
  'El material de envasado',
  'Las condiciones de almacenaje',
  'El potencial de interacción con otros medicamentos, suplementos o materiales de envasado',
  'El tiempo entre la entrega y el uso de la medicación por el paciente',
  'Cualquier otra información relevante',
];

// Anexo J: primera entrega
export const PRIMERA_ENTREGA = [
  { grupo: 'Se le ha explicado el SPD', id: 'garantias', t: 'Conoce las garantías legales' },
  { grupo: 'Se le ha explicado el SPD', id: 'consiste', t: 'Sabe en qué consiste' },
  { grupo: 'Se le ha explicado el SPD', id: 'reposicion', t: 'Conoce requisitos para reposición' },
  { grupo: '', id: 'identifica', t: 'Identifica «su» dispositivo SPD' },
  { grupo: 'Manejo del dispositivo SPD', id: 'utilizar', t: 'Se enseñó cómo debe utilizarlo' },
  { grupo: 'Manejo del dispositivo SPD', id: 'conservar', t: 'Se enseñó cómo debe conservarlo' },
  { grupo: 'Manejo del dispositivo SPD', id: 'caducidad', t: 'Se advirtió de la fecha de caducidad' },
  { grupo: '', id: 'contenido', t: 'Identifica el contenido del dispositivo SPD' },
  { grupo: '', id: 'ficha', t: 'Se ha rellenado la ficha del paciente' },
];

// Requisitos técnicos y anexo Ñ: condiciones de la zona de elaboración
export const AMBIENTE = { tMin: 15, tMax: 25, hMin: 40, hMax: 60 };

// Anexo P: plan de limpieza
export const LIMPIEZA = {
  diaria: { nombre: 'Diaria', tareas: ['Limpieza y desinfección de mesas y superficies de trabajo', 'Limpieza del material utilizado', 'Limpieza del suelo', 'Vaciado y limpieza de papeleras', 'Limpieza de teléfonos y equipos informáticos'] },
  mensual: { nombre: 'Mensual', tareas: ['Limpieza de baldas, estanterías y superficies de almacenamiento'] },
  anual: { nombre: 'Anual', tareas: ['Limpieza interior de armarios y cajones', 'Limpieza de paredes y zonas de difícil acceso'] },
  extra: { nombre: 'Por riesgo de contaminación cruzada', tareas: ['Limpieza de la superficie de trabajo y del material antes de la preparación', 'Limpieza de la superficie de trabajo y del material después de la preparación'] },
};

// Mensajes de seguridad de la etiqueta (entrega de la medicación al paciente)
export const MENSAJE_SEGURIDAD = 'Guardar en lugar fresco, seco, protegido de la luz y fuera del alcance de los niños. Evitar baño y cocina. No usar después de la fecha de caducidad.';

export const PLAZOS = { declaracionAnios: 5, formacionAnios: 5, conservacionAnios: 1, convenioAvisoDias: 60 };

export const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export const TOMAS = [['D', 'Desayuno'], ['A', 'Almuerzo'], ['C', 'Cena'], ['N', 'Noche']];

export const ESTADOS_SPD = {
  borrador: { t: 'En preparación', c: 'neutro' },
  elaborado: { t: 'Pendiente de verificar', c: 'aviso' },
  verificado: { t: 'Verificado, sin entregar', c: 'info' },
  entregado: { t: 'Entregado', c: 'ok' },
  noapto: { t: 'No apto', c: 'error' },
  anulado: { t: 'Anulado', c: 'error' },
};
