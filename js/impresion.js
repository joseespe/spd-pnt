// Documentos imprimibles: los anexos del PNT rellenados con los datos de la aplicación.
import { html, raw, ff, ffh, fechaLarga, nf, hoy, nombreMes } from './util.js';
import { db } from './db.js';
import * as P from './pnt.js';
import { posologia, lotes, caducidadLinea, fueraDeRango } from './modelo.js';

const LOPD = 'De acuerdo con lo establecido en la Ley Orgánica 3/2018, de 5 de diciembre, de Protección de Datos Personales y garantía de los derechos digitales, los datos que se faciliten se incorporarán a una base de datos propiedad de la Oficina de Farmacia, con la única finalidad de ofrecer una mejor asistencia sanitaria y atención farmacéutica.';

const COMPROMISOS = extra => [
  'Mantener una estricta confidencialidad con sus datos de carácter personal, especialmente los relativos a la salud.',
  'Custodiar adecuadamente los medicamentos restantes.',
  `Realizar las actividades del proceso siguiendo las normas establecidas en el Procedimiento Normalizado de Trabajo${extra}, y el documento de criterios consensuados entre las CCAA y la AEMPS para la preparación de SPD por parte de las oficinas de farmacia.`,
  'Proporcionar la información necesaria para facilitar la correcta utilización de los medicamentos.',
  'Realizar un seguimiento de los tratamientos con el fin de mejorar el cumplimiento de la terapia y prevenir, detectar y resolver las incidencias surgidas durante el proceso.',
];

// ---------- Vista previa ----------
export function previa(titulo, contenido) {
  const z = document.getElementById('previa');
  z.innerHTML = html`<div class="previa-barra"><b>${titulo}</b><span class="hueco"></span>
    <button class="btn" data-p="imprimir">Imprimir</button><button class="btn sec" data-p="cerrar">Cerrar</button></div>
    <div class="previa-hojas">${contenido}</div>`;
  z.hidden = false;
  document.body.classList.add('con-previa');
  const cerrar = () => { z.hidden = true; z.innerHTML = ''; document.body.classList.remove('con-previa'); document.removeEventListener('keydown', tecla); };
  const tecla = e => { if (e.key === 'Escape') cerrar(); };
  document.addEventListener('keydown', tecla);
  z.onclick = e => {
    const a = e.target.closest('[data-p]')?.dataset.p;
    if (a === 'imprimir') window.print();
    if (a === 'cerrar') cerrar();
  };
  z.querySelector('[data-p=imprimir]').focus();
}

// ---------- Piezas comunes ----------
export async function datosFarmacia() {
  const f = (await db.get('config', 'farmacia')) || {};
  const us = await db.todos('usuarios');
  const titular = us.find(u => u.titular && u.activo) || us.find(u => u.tipo === 'farmaceutico' && u.activo) || {};
  return { ...f, titularNombre: titular.nombre || '', titularColegiado: titular.colegiado || '' };
}
const dir = f => [f.direccion, f.poblacion, f.provincia].filter(Boolean).join(', ');
const cab = (f, anexo) => html`<header class="doc-cab"><div><b>${f.nombre || 'Farmacia'}</b>${f.numero ? html` · nº ${f.numero}` : ''}<br>${dir(f)}${f.telefono ? html` · Tel. ${f.telefono}` : ''}</div><div class="doc-ref">${anexo}<br>PNT SPD CACOF · ed. 6</div></header>`;
const hueco = (v, mm = 45) => v ? html`<b>${v}</b>` : html`<span class="raya" style="min-width:${mm}mm"></span>`;
const lugarFecha = (f, fecha) => html`<p class="lugar">En ${hueco(f.poblacion, 35)}, a ${fecha ? fechaLarga(fecha) : raw('<span class="raya" style="min-width:60mm"></span>')}</p>`;
const firmas = (a, b) => html`<div class="firmas"><div>${a}</div>${b ? html`<div>${b}</div>` : ''}</div>`;
const casilla = on => raw(on ? '☒' : '☐');
const pie = () => html`<p class="doc-lopd">${LOPD}</p>`;
const firmadoPor = x => x ? html`${x.nombre}<br><small>Firmado con PIN el ${ffh(x.ts)}</small>` : raw('<span class="sin-firma">Sin firmar</span>');

// ---------- Anexo B1: autorización del paciente ambulatorio ----------
export function autorizacionB1(p, f) {
  const quien = p.responsable
    ? html`D./Dª ${hueco(p.responsable, 60)}, con DNI ${hueco(p.responsableDni, 30)}, como responsable de la medicación de D./Dª ${hueco(p.nombre, 60)}, con DNI ${hueco(p.dni, 30)}.`
    : html`D./Dª ${hueco(p.nombre, 60)}, con DNI ${hueco(p.dni, 30)}, en nombre propio.`;
  const dep = p.autorizacion?.deposito;
  return html`<section class="hoja">${cab(f, 'Anexo B1')}
    <h1>Autorización del paciente para el Sistema Personalizado de Dosificación</h1>
    <p>${quien}</p>
    <p>Autorizo a la farmacia ${hueco(f.nombre, 50)} a preparar mi medicación en un Sistema Personalizado de Dosificación (SPD). Para esa finalidad, consiento que se lleve a cabo dicho tratamiento con mis datos farmacéuticos, personales y de salud, de los que no se hará otro uso sin mi autorización expresa.</p>
    <p>Manifiesto haber sido informado de todo el proceso de preparación del SPD, y que el servicio se inicia a petición mía y se llevará a cabo en tanto permanezca este acuerdo. Igualmente, me comprometo a comunicar las incidencias relacionadas con el uso del dispositivo y a la mayor brevedad los cambios que los médicos introduzcan en mi medicación, y a llevar las recetas médicas con suficiente antelación.</p>
    <p>Dejo en depósito en la oficina de Farmacia mi medicación para el SPD. &nbsp; ${casilla(dep === 'si')} Sí &nbsp; ${casilla(dep === 'no')} No</p>
    ${p.autorizacion?.importe ? html`<p>He sido informado del importe del servicio: <b>${p.autorizacion.importe}</b>.</p>` : ''}
    <p>Por su parte, el titular de la farmacia D./Dª ${hueco(f.titularNombre, 60)}, con DNI ${hueco(f.titularDni, 30)}, tras haber comprobado que el paciente cumple los criterios de inclusión en el servicio, se compromete a:</p>
    <ul>${COMPROMISOS('').map(c => html`<li>${c}</li>`)}</ul>
    ${criteriosBloque(p)}
    ${lugarFecha(f, p.autorizacion?.fecha)}
    ${firmas('Firma del paciente o representante:', 'Firma del farmacéutico/a:')}
    ${pie()}</section>`;
}
function criteriosBloque(p) {
  if (!p.criterios?.length && !p.justificacion) return '';
  return html`<div class="doc-nota"><b>Criterios de inclusión comprobados</b>
    <ul>${P.CRITERIOS.filter(c => p.criterios?.includes(c.id)).map(c => html`<li>${c.t}</li>`)}</ul>
    ${p.justificacion ? html`<p>Valoración riesgo-beneficio: ${p.justificacion}</p>` : ''}</div>`;
}

// ---------- Anexo B2: autorización del centro sociosanitario ----------
export function autorizacionB2(c, residentes, f) {
  return html`<section class="hoja">${cab(f, 'Anexo B2')}
    <h1>Autorización del centro sociosanitario para el Sistema Personalizado de Dosificación</h1>
    <p>D./Dª ${hueco(c.responsable, 60)}, con DNI ${hueco(c.responsableDni, 30)}, como gerente y responsable de la medicación del Centro ${hueco(c.nombre, 50)}, ubicado en ${hueco(c.poblacion, 35)}, provincia de ${hueco(c.provincia, 30)}, calle ${hueco(c.direccion, 60)}.</p>
    <p>Autorizo a la farmacia ${hueco(f.nombre, 50)} a preparar la medicación de los pacientes detallados en el listado adjunto, tras haber comprobado que cumplen los criterios de inclusión en el servicio, en un Sistema Personalizado de Dosificación (SPD). Para esa finalidad, consiento que se lleve a cabo dicho tratamiento de los datos farmacéuticos, personales y de salud, de los que no se hará otro uso sin mi autorización expresa. Manifiesto haber sido informado de todo el proceso de preparación del SPD, y que el servicio se inicia a petición mía y se llevará a cabo en tanto permanezca este acuerdo.</p>
    <p>El centro sociosanitario establecerá un interlocutor y una vía de comunicación${c.interlocutor ? html` (<b>${c.interlocutor}</b>${c.via ? html`, ${c.via}` : ''})` : ''} y se compromete a:</p>
    <ul><li>Comunicar en la Oficina de Farmacia y a la mayor brevedad los cambios que los médicos introduzcan en la medicación, las incidencias relacionadas con el uso del dispositivo y a llevar las recetas médicas con suficiente antelación.</li>
      <li>Comunicar en la Oficina de Farmacia las bajas por fallecimiento de los pacientes del centro a los que se les esté proporcionando el servicio SPD.</li></ul>
    <p>Se deja en depósito en la Oficina de Farmacia la medicación para el SPD. &nbsp; ${casilla(c.deposito === 'si')} Sí &nbsp; ${casilla(c.deposito === 'no')} No</p>
    <p>Por su parte, el titular de la farmacia D./Dª ${hueco(f.titularNombre, 60)}, con DNI ${hueco(f.titularDni, 30)}, se compromete a:</p>
    <ul>${COMPROMISOS(', y por el personal cualificado para ello').map(x => html`<li>${x}</li>`)}</ul>
    ${lugarFecha(f, c.autorizacionFecha)}
    ${firmas('Firma del responsable del centro:', 'Firma del farmacéutico/a:')}
    ${pie()}</section>
    <section class="hoja">${cab(f, 'Anexo B2 · listado adjunto')}
    <h1>Pacientes incluidos en el servicio SPD</h1>
    <p>Centro: <b>${c.nombre}</b>. Pacientes cuya idoneidad se ha valorado y que cumplen los criterios de inclusión.</p>
    <table class="doc-tabla"><thead><tr><th>Nº ficha</th><th>Paciente</th><th>DNI</th><th>Criterio de inclusión</th></tr></thead><tbody>
    ${residentes.length ? residentes.map(p => html`<tr><td>${p.ficha}</td><td>${p.nombre}</td><td>${p.dni}</td><td>${P.CRITERIOS.filter(x => p.criterios?.includes(x.id)).map(x => x.t.split(/[.(]/)[0]).join('; ')}${p.justificacion ? html`<br><small>${p.justificacion}</small>` : ''}</td></tr>`) : raw('<tr><td colspan="4">Sin pacientes</td></tr>')}
    </tbody></table>
    ${lugarFecha(f, c.autorizacionFecha)}
    ${firmas('Firma del responsable del centro:', 'Firma del farmacéutico/a:')}</section>`;
}

// ---------- Anexo C: ficha del paciente ----------
export function fichaC(p, f) {
  const fila = (a, b, c, d) => html`<tr><th>${a}</th><td${c === undefined ? raw(' colspan="3"') : ''}>${b}</td>${c !== undefined ? html`<th>${c}</th><td>${d}</td>` : ''}</tr>`;
  const meds = p.meds || [];
  return html`<section class="hoja">${cab(f, 'Anexo C')}
    <h1>Sistema Personalizado de Dosificación · Ficha del paciente</h1>
    <table class="doc-tabla ficha"><tbody>
      ${fila('Ficha nº', p.ficha, 'Fecha', ff(p.alta))}
      ${fila('Nombre', p.nombre, 'Fecha de nacimiento', ff(p.nacimiento))}
      ${fila('DNI', p.dni, 'Nº SS', p.nss)}
      ${fila('Dirección', p.direccion)}
      ${fila('Población', p.poblacion, 'Código postal', p.cp)}
      ${fila('Teléfonos', [p.telefono, p.telefono2].filter(Boolean).join(' · '))}
      ${fila('Email', p.email)}
      ${fila('Familiar próximo', p.familiar, 'Teléfono', p.familiarTel)}
      ${fila('Email', p.familiarEmail)}
      ${fila('Médico de cabecera', p.medico, 'Teléfono', p.medicoTel)}
      ${fila('Email', p.medicoEmail)}
      ${fila('Enfermedades crónicas', p.cronicas)}
      ${fila('Alergias e intolerancias', p.alergias)}
      ${fila('Observaciones', p.observaciones)}
    </tbody></table>${pie()}</section>
    <section class="hoja">${cab(f, 'Anexo C · página 2')}
    <h1>Ficha del paciente · Tratamiento</h1><p>Paciente: <b>${p.nombre}</b> · Ficha nº ${p.ficha}</p>
    <table class="doc-tabla"><thead><tr><th>Medicamento · C.N.</th><th>Médico prescriptor</th><th>Patología y vía de administración</th><th>Inicio</th><th>Final</th><th>Incidencias</th></tr></thead><tbody>
    ${meds.map(m => html`<tr><td><b>${m.nombre}</b>${m.dosis ? html` ${m.dosis}` : ''}<br><small>${m.cn ? html`C.N. ${m.cn} · ` : ''}${posologia(m)}</small></td><td>${m.prescriptor}</td><td>${[m.patologia, m.via].filter(Boolean).join(' · ')}</td><td>${ff(m.inicio)}</td><td>${ff(m.fin)}</td><td>${(p.incidencias || []).filter(i => i.medId === m.id).map(i => html`${ff(i.fecha)}: ${i.texto}<br>`)}</td></tr>`)}
    ${filasVacias(Math.max(0, 8 - meds.length), 6)}
    </tbody></table>${pie()}</section>`;
}
const filasVacias = (n, cols) => Array.from({ length: n }, () => raw(`<tr class="vacia">${'<td>&nbsp;</td>'.repeat(cols)}</tr>`));

// ---------- Anexos D y E: cartas al médico ----------
function pieCarta(f, firmante) {
  return html`${lugarFecha(f, hoy())}
    <table class="doc-firma-carta"><tbody>
      <tr><td>Farmacéutico responsable del programa SPD:</td><td><b>${firmante?.nombre || f.titularNombre}</b></td></tr>
      <tr><td>Nº de colegiado y provincia:</td><td>${[firmante?.colegiado ?? f.titularColegiado, f.provincia].filter(Boolean).join(' · ')}</td></tr>
      <tr><td>Firma:</td><td class="alto"></td></tr>
      <tr><td>Email:</td><td>${f.email}</td></tr>
      <tr><td>Teléfono farmacia:</td><td>${f.telefono}</td></tr>
      <tr><td>Teléfono móvil:</td><td>${f.movil}</td></tr>
    </tbody></table>`;
}
export function cartaD(p, f, firmante) {
  return html`<section class="hoja carta">${cab(f, 'Anexo D')}
    <p>Apreciado/a Dr./Dra. ${hueco(p.medico, 70)}:</p>
    <p>Con esta carta le comunico que esta farmacia ofrece el Sistema Personalizado de Dosificación o SPD. Este sistema es un dispositivo de dosificación personalizada en el cual el farmacéutico, siguiendo un Procedimiento Normalizado de Trabajo propuesto por el Consejo Andaluz de Farmacéuticos, deposita, según su prescripción, los medicamentos (fuera de su envase original o recortado en algunos casos) que toma el paciente en los alvéolos correspondientes. Cada dispositivo va provisto de una etiqueta que describe los medicamentos incluidos en el mismo (nombre comercial, posología y las características físicas de los medicamentos para facilitar la identificación). Para evitar errores se incluye, además, otra etiqueta en la que se facilitan los datos correspondientes a los medicamentos utilizados por este paciente que no pueden incluirse en este dispositivo (jarabes, gotas, etc.).</p>
    <p>Con este programa pretendemos mejorar la organización de los medicamentos e incidir de manera directa en una mejor observancia terapéutica, con el fin de que el tratamiento que usted ha prescrito al paciente D./Dª ${hueco(p.nombre, 60)} se cumpla de forma correcta, detectando posibles incumplimientos e informándole de los posibles problemas que pudiesen aparecer.</p>
    <p>Se adjunta Ficha del paciente con su tratamiento completo. Si hubiera alguna discrepancia, ruego se ponga en contacto conmigo a la mayor brevedad posible, en el correo o teléfonos abajo indicados.</p>
    <p>Agradecemos por adelantado su colaboración y le saludamos cordialmente,</p>
    ${pieCarta(f, firmante)}</section>${fichaC(p, f)}`;
}
export function cartaE(p, incidencias, f, firmante) {
  return html`<section class="hoja carta">${cab(f, 'Anexo E')}
    <p>Apreciado/a Dr./Dra. ${hueco(p.medico, 70)}:</p>
    <p>En el proceso de preparación del Sistema Personalizado de Dosificación (SPD) al paciente D./Dª ${hueco(p.nombre, 60)}, he detectado las siguientes incidencias en su tratamiento:</p>
    <ul class="doc-incidencias">${incidencias.map(i => html`<li><b>${i.tipo}</b>${i.med ? html` · ${i.med}` : ''}<br>${i.texto}</li>`)}</ul>
    <p>Ruego me confirme a la mayor brevedad, en el correo o teléfonos abajo indicados, si el tratamiento es correcto o si por el contrario decide introducir algún cambio en el mismo.</p>
    <p>Agradecemos por adelantado su colaboración y le saludamos cordialmente,</p>
    ${pieCarta(f, firmante)}</section>`;
}

// ---------- Anexo F: hoja de trabajo ----------
export function hojaF(s, f) {
  const v = s.verif?.items || {};
  let grupo = '';
  return html`<section class="hoja">${cab(f, 'Anexo F')}
    <h1>Hoja de trabajo para la preparación de SPD</h1>
    <table class="doc-tabla ficha"><tbody>
      <tr><th>Paciente</th><td>${s.paciente}</td><th>Nº SPD</th><td><b>${s.num}</b></td></tr>
      <tr><th>Periodo de uso</th><td>${ff(s.desde)} a ${ff(s.hasta)}</td><th>Fecha de elaboración</th><td>${ff(s.elaboracion)}</td></tr>
      <tr><th>Estado</th><td>${P.ESTADOS_SPD[s.estado].t}</td><th>Fecha de caducidad del SPD</th><td><b>${ff(s.caducidad)}</b></td></tr>
      ${s.material ? html`<tr><th>Dispositivo</th><td colspan="3">${s.material.nombre}${s.material.fabricante ? ` (${s.material.fabricante})` : ''} · lote ${s.material.lote} · ${s.sellado === 'termo' ? 'termosellado' : 'sellado en frío'}${s.ambiente ? ` · zona de elaboración a ${nf(s.ambiente.temp)} ºC y ${nf(s.ambiente.hum)} %` : ''}</td></tr>` : ''}
    </tbody></table>
    <table class="doc-tabla centro"><thead><tr><th rowspan="2">C.N.</th><th rowspan="2" class="izq">Medicamento</th><th colspan="4">Posología</th><th rowspan="2">Uds.</th><th rowspan="2">Vía</th><th rowspan="2">Lote</th><th rowspan="2">Caducidad</th><th rowspan="2" class="izq">Incidencias</th></tr>
      <tr><th>D</th><th>A</th><th>C</th><th>N</th></tr></thead><tbody>
      ${s.lineas.map(l => html`<tr><td>${l.cn}</td><td class="izq"><b>${l.nombre}</b>${l.dosis ? html` ${l.dosis}` : ''}${(l.prec || []).length ? html`<br><small>${P.PRECAUCIONES.filter(x => l.prec.includes(x.id)).map(x => x.corto).join(' · ')}</small>` : ''}</td>
        <td>${nf(l.D || 0)}</td><td>${nf(l.A || 0)}</td><td>${nf(l.C || 0)}</td><td>${nf(l.N || 0)}</td><td><b>${nf(l.uds)}</b></td><td>${l.via}</td><td>${lotes(l).join(', ')}</td><td>${ff(caducidadLinea(l))}</td><td class="izq">${l.incid}</td></tr>`)}
    </tbody></table>
    ${s.noIncluidos?.length ? html`<p class="doc-menor"><b>No incluidos en el dispositivo:</b> ${s.noIncluidos.map(n => `${n.nombre} (${n.posologia || 'sin pauta'})`).join('; ')}</p>` : ''}
    ${s.justificacion ? html`<div class="doc-nota"><b>Más de ${P.MAX_DISPOSITIVOS} dispositivos: justificación y análisis de riesgo.</b> ${s.justificacion.texto}</div>` : ''}
    <table class="doc-tabla"><thead><tr><th class="izq">Control de verificación</th><th>Apto</th><th>No apto</th></tr></thead><tbody>
      ${P.VERIFICACION.map(it => {
        const cabecera = it.grupo !== grupo ? html`<tr class="sub"><td colspan="3">${it.grupo}</td></tr>` : '';
        grupo = it.grupo;
        return html`${cabecera}<tr><td>${it.t}</td><td class="c">${casilla(v[it.id] === 'apto')}</td><td class="c">${casilla(v[it.id] === 'noapto')}</td></tr>`;
      })}
    </tbody></table>
    ${s.verif?.obs ? html`<p class="doc-menor">Observaciones de la verificación: ${s.verif.obs}</p>` : ''}
    ${s.anot?.length ? html`<div class="doc-nota"><b>Anotaciones posteriores</b>${s.anot.map(a => html`<br>${ffh(a.ts)} · ${a.usuario}: ${a.texto}`)}</div>` : ''}
    ${s.anulado ? html`<div class="doc-nota"><b>ANULADO</b> el ${ffh(s.anulado.ts)} por ${s.anulado.usuario}: ${s.anulado.motivo}</div>` : ''}
    <div class="firmas"><div>Farmacéutico elaborador:<br>${firmadoPor(s.elaborador)}</div><div>Farmacéutico verificador:<br>${firmadoPor(s.verif?.id ? s.verif : null)}</div></div>
    ${s.huella ? html`<p class="doc-huella">Huella del registro: ${s.huella}</p>` : ''}</section>`;
}

// ---------- Anexos G y H: etiquetas ----------
export function etiquetas(s, f, cual = 'ambas') {
  const ancho = f.etiquetaAncho || 100;
  const anverso = html`<div class="etiqueta" style="width:${ancho}mm">
    <div class="et-cab"><b>Sistema Personalizado de Dosificación (SPD)</b><span>Nº registro: <b>${s.num}</b></span></div>
    <p class="et-paciente">${s.paciente}</p>
    <p>${f.nombre}${f.numero ? ` · nº ${f.numero}` : ''} · ${dir(f)}${f.telefono ? ` · Tel. ${f.telefono}` : ''}</p>
    <p>Desde: <b>${ff(s.desde)}</b> &nbsp; Hasta: <b>${ff(s.hasta)}</b></p>
    <p class="et-cad">Caducidad del SPD: <b>${ff(s.caducidad)}</b></p>
    <p class="et-sub">Medicamentos no incluidos en el dispositivo</p>
    ${s.noIncluidos?.length ? html`<table><tbody>${s.noIncluidos.map(n => html`<tr><td>${n.nombre}</td><td>${n.posologia}</td></tr>`)}</tbody></table>` : raw('<p>Ninguno</p>')}
    <p class="et-seg">${P.MENSAJE_SEGURIDAD}</p></div>`;
  const reverso = html`<div class="etiqueta" style="width:${ancho}mm">
    <div class="et-cab"><b>Sistema Personalizado de Dosificación (SPD)</b><span>Nº registro: <b>${s.num}</b></span></div>
    <p class="et-sub">Medicamentos incluidos en el dispositivo</p>
    <p>Desde: <b>${ff(s.desde)}</b> &nbsp; Hasta: <b>${ff(s.hasta)}</b></p>
    <table><thead><tr><th>C.N.</th><th>Medicamento</th><th>Lote</th><th>Posología</th><th>Vía</th><th>Aspecto</th></tr></thead><tbody>
    ${s.lineas.map(l => html`<tr><td>${l.cn}</td><td>${l.nombre}${l.dosis ? ` ${l.dosis}` : ''}</td><td>${lotes(l).join(', ')}</td><td>${posologia(l)}</td><td>${l.via}</td><td>${l.aspecto}</td></tr>`)}
    </tbody></table></div>`;
  return html`<section class="hoja suelta">${cual !== 'reverso' ? html`<p class="no-imp et-titulo">Anexo G · anverso</p>${anverso}` : ''}
    ${cual !== 'anverso' ? html`<p class="no-imp et-titulo">Anexo H · reverso</p>${reverso}` : ''}</section>`;
}

// ---------- Anexo I: hoja de registro del tratamiento para el paciente ----------
export function hojaI(p, f, firmante) {
  const meds = (p.meds || []).filter(m => !m.fin || m.fin >= hoy());
  return html`<section class="hoja">${cab(f, 'Anexo I')}
    <h1>Hoja de registro del tratamiento para el paciente</h1>
    <table class="doc-tabla ficha"><tbody>
      <tr><th>Nombre del paciente</th><td colspan="3">${p.nombre}</td></tr>
      <tr><th>Nombre del médico</th><td>${p.medico}</td><th>Teléfono</th><td>${p.medicoTel}</td></tr>
      <tr><th>Nombre del farmacéutico</th><td>${firmante?.nombre || f.titularNombre}</td><th>Teléfono</th><td>${f.telefono}</td></tr>
    </tbody></table>
    <table class="doc-tabla"><thead><tr><th>Medicamento · C.N.</th><th>Fecha de prescripción</th><th>Médico prescriptor</th><th>Dosis</th><th>Posología</th><th>Vía</th><th>Incluida en dispositivo</th></tr></thead><tbody>
    ${meds.map(m => html`<tr><td><b>${m.nombre}</b>${m.cn ? html`<br><small>C.N. ${m.cn}</small>` : ''}</td><td>${ff(m.prescrito)}</td><td>${m.prescriptor}</td><td>${m.dosis}</td><td>${posologia(m)}</td><td>${m.via}</td><td class="c"><b>${m.acond !== 'no' && !m.demanda ? 'SÍ' : 'NO'}</b></td></tr>`)}
    ${filasVacias(Math.max(0, 6 - meds.length), 7)}
    </tbody></table>
    <p><b>Observaciones:</b> ${p.alergias ? html`Alergias e intolerancias: ${p.alergias}. ` : ''}</p>
    <p class="doc-menor">${P.MENSAJE_SEGURIDAD} El dispositivo vacío puede depositarse en el punto SIGRE de la farmacia.</p>
    <p>Fecha: ${ff(hoy())}</p>${firmas('Firma del farmacéutico/a:')}</section>`;
}

// ---------- Anexo J: primera entrega ----------
export function hojaJ(s, f) {
  const pe = s.entrega?.primera || { items: {} };
  let grupo = null;
  return html`<section class="hoja">${cab(f, 'Anexo J')}
    <h1>Hoja de registro para la primera entrega</h1>
    <table class="doc-tabla ficha"><tbody>
      <tr><th>Paciente</th><td>${s.paciente}</td><th>Fecha de entrega</th><td>${ff(s.entrega?.fecha)}</td></tr>
      <tr><th>Nº registro SPD</th><td>${s.num}</td><th>Fecha previsible 2ª entrega</th><td>${ff(pe.segunda)}</td></tr>
    </tbody></table>
    <table class="doc-tabla"><thead><tr><th class="izq">Verificaciones</th><th>Sí</th><th>No</th><th class="izq">Observaciones</th></tr></thead><tbody>
    ${P.PRIMERA_ENTREGA.map(it => {
      const c = it.grupo && it.grupo !== grupo ? html`<tr class="sub"><td colspan="4">${it.grupo}</td></tr>` : '';
      grupo = it.grupo;
      const r = pe.items?.[it.id];
      return html`${c}<tr><td>${it.t}</td><td class="c">${casilla(r === 'si')}</td><td class="c">${casilla(r === 'no')}</td><td>${pe.obs?.[it.id]}</td></tr>`;
    })}
    </tbody></table>
    <p><b>Observaciones:</b> ${s.entrega?.obs}</p>
    <p>Verificación realizada por: <b>${s.entrega?.nombre}</b> &nbsp; Fecha y hora: ${ffh(s.entrega?.ts)}</p>
    ${firmas('Firma:')}</section>`;
}

// ---------- Anexo L: convenio con el centro ----------
export function convenioL(c, f) {
  return html`<section class="hoja">${cab(f, 'Anexo L')}
    <h1>Convenio de colaboración entre la oficina de farmacia y el centro sociosanitario</h1>
    <p>Convenio entre la Oficina de Farmacia ${hueco(f.nombre, 50)} y ${hueco(c.nombre, 50)}.</p>
    ${lugarFecha(f, c.convenioFecha)}
    <h2>Reunidos</h2>
    <p>De una parte, D./Dª ${hueco(f.titularNombre, 60)}, con DNI ${hueco(f.titularDni, 30)}, Farmacéutico/a titular de la Oficina de Farmacia ${hueco(f.nombre, 50)}.</p>
    <p>Y de otra, D./Dª ${hueco(c.responsable, 60)}, con DNI ${hueco(c.responsableDni, 30)}, Responsable del Centro Sociosanitario ${hueco(c.nombre, 50)}.</p>
    <p>Acuerdan la preparación de la medicación de los residentes en un Sistema Personalizado de Dosificación (SPD).</p>
    <p>El titular de la Oficina de Farmacia se compromete a:</p>
    <ul><li>Garantizar y asumir la responsabilidad técnica de la adquisición, de la calidad, correcta conservación, cobertura de las necesidades, custodia, preparación de fórmulas magistrales o preparados oficinales y dispensación de los medicamentos precisos para atender los tratamientos de las personas residentes.</li>
      <li>Garantizar la elaboración y suministro de sistemas personalizados de dosificación por un Profesional Farmacéutico.</li>
      <li>Establecer un servicio de información de medicamentos para todo el personal del centro residencial y colaborar con los sistemas de farmacovigilancia.</li>
      <li>Llevar a cabo actividades de promoción, prevención de la enfermedad y educación sanitarias sobre cuestiones de su competencia dirigidas al personal y personas acogidas en los centros sociosanitarios.</li></ul>
    <p>El Centro Sociosanitario se compromete a:</p>
    <ul><li>Permitir a los profesionales sanitarios responsables del control y dispensación de los medicamentos el acceso a las instalaciones para el ejercicio de sus funciones.</li>
      <li>Responder directamente de la correcta custodia y conservación del equipamiento, medicamentos y productos sanitarios depositados en los centros.</li>
      <li>Definir un interlocutor y el canal de comunicación para las comunicaciones con el farmacéutico${c.interlocutor ? html`: <b>${c.interlocutor}</b>${c.via ? html` (${c.via})` : ''}` : ''}.</li></ul>
    <p>A este documento se adjuntará el modelo de autorización, firmado por ambas partes.</p>
    ${c.procedimientos ? html`<div class="doc-nota"><b>Procedimientos y acuerdos de entrega:</b> ${c.procedimientos}</div>` : ''}
    <p>La vigencia del presente contrato tendrá carácter anual, siendo prorrogable por el mismo período de tiempo, salvo manifestación expresa de alguna de las partes implicadas 2 meses antes del término del mismo.</p>
    <p>Y en prueba de conformidad, firman el presente documento por duplicado, en lugar y fecha al principio indicados.</p>
    ${firmas('El farmacéutico titular:', 'El responsable del centro:')}</section>`;
}

// ---------- Anexos M y N: declaración responsable y cese ----------
export function declaracionM(f) {
  return html`<section class="hoja">${cab(f, 'Anexo M')}
    <p><b>A/A Delegación Territorial de Sanidad de ${hueco(f.provincia, 40)}</b></p>
    <h1>Declaración responsable</h1>
    <p>Don/Doña ${hueco(f.titularNombre, 70)}, con DNI ${hueco(f.titularDni, 30)} y correo electrónico ${hueco(f.email, 50)}.</p>
    <p>Declaro/Declaramos, bajo mi/nuestra responsabilidad, ante las autoridades sanitarias competentes:</p>
    <p>Que la oficina de farmacia con NICA ${hueco(f.nica, 30)} y domicilio en ${hueco(dir(f), 80)}, de la que soy titular/somos cotitulares, cumple con los requisitos establecidos en la normativa vigente, los protocolos y procedimientos normalizados de trabajo aplicables, para preparar medicación en SPD (Sistemas Personalizados de Dosificación), disponiendo de la documentación que así lo acredita, que se pondrá a disposición de la Administración cuando le sea requerida, y que me/nos comprometo/comprometemos a mantener el cumplimiento de las anteriores obligaciones durante el período de tiempo inherente a dicho ejercicio, de conformidad con lo previsto en el artículo 69 de la Ley 39/2015, de 1 de octubre, del Procedimiento Administrativo Común de las Administraciones Públicas.</p>
    <p>Que me comprometo/nos comprometemos a comunicar el cese en la actividad cuando ésta se produzca, y a volver a presentar una nueva declaración responsable cuando la oficina de farmacia mantenga la actividad y se produzca alguna de las siguientes circunstancias:</p>
    <ul><li>Que exista cualquier cambio sustancial en las condiciones declaradas inicialmente (en las instalaciones, en el sistema de preparación empleado, etc.).</li>
      <li>Cuando exista una actualización en la normativa vigente.</li>
      <li>Cuando hayan pasado 5 años de haber presentado la última declaración.</li></ul>
    ${firmas('Sello, fecha y firma')}</section>`;
}
export function ceseN(f, fecha) {
  return html`<section class="hoja">${cab(f, 'Anexo N')}
    <p><b>A/A Delegación Territorial de Sanidad de ${hueco(f.provincia, 40)}</b></p>
    <h1>Comunicación de cese de actividad</h1>
    <p>Don/Doña ${hueco(f.titularNombre, 70)}, con DNI ${hueco(f.titularDni, 30)} y correo electrónico ${hueco(f.email, 50)}, titular/cotitular de la farmacia con NICA ${hueco(f.nica, 30)} y domicilio en ${hueco(dir(f), 80)}.</p>
    <p>Comunico/Comunicamos, ante las autoridades sanitarias competentes, el cese en la actividad del servicio de preparación de Sistemas Personalizados de Dosificación (SPD) con fecha de efecto ${fecha ? html`<b>${ff(fecha)}</b>` : raw('....... / ....... / .......')}.</p>
    ${firmas('Sello, fecha y firma')}</section>`;
}

// ---------- Anexo Ñ: temperatura y humedad ----------
export function ambienteN(mes, regs, f) {
  return html`<section class="hoja">${cab(f, 'Anexo Ñ')}
    <h1>Hoja de control de temperatura y humedad</h1>
    <p>Zona de elaboración SPD · Mes: <b>${nombreMes(mes)}</b> · Dispositivo de medición: ${hueco(f.medidor, 50)}</p>
    <table class="doc-tabla centro"><thead><tr><th>Fecha</th><th>Hora</th><th>Tª ambiente<br><small>(15 ºC - 25 ºC)</small></th><th>Humedad relativa<br><small>(40 % - 60 %)</small></th><th>Responsable</th><th class="izq">Observaciones / acción correctora</th></tr></thead><tbody>
    ${regs.map(r => html`<tr><td>${ff(r.fecha)}</td><td>${r.hora}</td><td>${nf(r.temp)} ºC</td><td>${nf(r.hum)} %</td><td>${r.usuario}</td><td class="izq">${fueraDeRango(r).length ? html`<b>Fuera de rango.</b> ` : ''}${r.obs}</td></tr>`)}
    ${filasVacias(Math.max(0, 6 - regs.length), 6)}
    </tbody></table></section>`;
}

// ---------- Anexo P: registro de limpieza ----------
export function limpiezaP(mes, regs, f) {
  return html`<section class="hoja">${cab(f, 'Anexo P')}
    <h1>Registro de limpieza de la zona de elaboración</h1>
    <p>Mes: <b>${nombreMes(mes)}</b></p>
    <table class="doc-tabla"><thead><tr><th>Fecha</th><th>Tipo</th><th>Tareas realizadas</th><th>Responsable</th><th>Observaciones</th></tr></thead><tbody>
    ${regs.map(r => html`<tr><td>${ff(r.fecha)} ${r.hora}</td><td>${P.LIMPIEZA[r.tipo].nombre}</td><td>${r.tareas.join('; ')}</td><td>${r.usuario}</td><td>${r.obs}</td></tr>`)}
    ${filasVacias(Math.max(0, 4 - regs.length), 5)}
    </tbody></table>
    <p class="doc-menor">Plan de limpieza (anexo P). Diariamente: ${P.LIMPIEZA.diaria.tareas.join('; ').toLowerCase()}. Mensualmente: ${P.LIMPIEZA.mensual.tareas.join('; ').toLowerCase()}. Anualmente: ${P.LIMPIEZA.anual.tareas.join('; ').toLowerCase()}. Siempre que sea necesario y, obligatoriamente, antes y después de cualquier preparación que pueda incrementar el riesgo de contaminación cruzada.</p></section>`;
}

// ---------- Entrega al centro sociosanitario ----------
export function albaran(e, c, spds, f) {
  return html`<section class="hoja">${cab(f, 'Entrega a centro sociosanitario')}
    <h1>Entrega de medicación preparada en SPD</h1>
    <table class="doc-tabla ficha"><tbody>
      <tr><th>Fecha de entrega</th><td>${ff(e.fecha)} ${e.hora}</td><th>Cantidad entregada</th><td>${spds.length} dispositivos</td></tr>
      <tr><th>Oficina de farmacia</th><td colspan="3">${f.nombre} · ${dir(f)}</td></tr>
      <tr><th>Residencia</th><td colspan="3">${c.nombre} · ${[c.direccion, c.poblacion, c.provincia].filter(Boolean).join(', ')}</td></tr>
      <tr><th>Periodo de medicación</th><td>${ff(e.desde)} a ${ff(e.hasta)}</td><th>Prospectos entregados</th><td>${e.prospectos ? 'Sí' : 'No'}</td></tr>
      <tr><th>Transporte</th><td>${e.transporte}</td><th>Temperatura en el transporte</th><td>${e.temp != null ? `${nf(e.temp)} ºC` : ''}</td></tr>
    </tbody></table>
    <table class="doc-tabla"><thead><tr><th>Nº SPD</th><th>Paciente</th><th>Desde</th><th>Hasta</th><th>Caducidad</th></tr></thead><tbody>
    ${spds.map(s => html`<tr><td>${s.num}</td><td>${s.paciente}</td><td>${ff(s.desde)}</td><td>${ff(s.hasta)}</td><td>${ff(s.caducidad)}</td></tr>`)}
    </tbody></table>
    ${e.obs ? html`<p><b>Observaciones:</b> ${e.obs}</p>` : ''}
    <div class="firmas"><div>Entrega (farmacia):<br>${e.usuario}<br><small>Firmado con PIN el ${ffh(e.ts)}</small></div><div>Recibe (centro): ${e.receptor}</div></div></section>`;
}

// ---------- Informe de trazabilidad ----------
export function informeTraza(consulta, filas, f) {
  return html`<section class="hoja">${cab(f, 'Trazabilidad')}
    <h1>Dispositivos y pacientes afectados</h1>
    <p>Búsqueda: <b>${consulta}</b> · Informe del ${ffh(new Date().toISOString())} · ${filas.length} resultados</p>
    <table class="doc-tabla"><thead><tr><th>Nº SPD</th><th>Paciente</th><th>Teléfono</th><th>Medicamento</th><th>Lote</th><th>Nº serie</th><th>Periodo</th><th>Estado</th></tr></thead><tbody>
    ${filas.map(x => html`<tr><td>${x.num}</td><td>${x.paciente}</td><td>${x.telefono}</td><td>${x.nombre}<br><small>C.N. ${x.cn}</small></td><td>${x.lote}</td><td>${x.serie}</td><td>${ff(x.desde)} a ${ff(x.hasta)}</td><td>${P.ESTADOS_SPD[x.estado].t}</td></tr>`)}
    </tbody></table></section>`;
}

// ---------- Portada del PNT personalizado: farmacéuticos implicados ----------
export function implicados(us, f) {
  return html`<section class="hoja">${cab(f, 'PNT personalizado')}
    <h1>Procedimiento Normalizado de Trabajo · Sistemas Personalizados de Dosificación</h1>
    <p>Personal implicado en el procedimiento en esta oficina de farmacia, con sus funciones.</p>
    <table class="doc-tabla"><thead><tr><th>Nombre y apellidos</th><th>Nº colegiado</th><th>Función</th><th>Última formación</th><th>Firma</th></tr></thead><tbody>
    ${us.map(u => html`<tr><td>${u.nombre}</td><td>${u.colegiado}</td><td>${u.funcion}</td><td>${ff(u.formacion)}</td><td class="alto"></td></tr>`)}
    </tbody></table>${lugarFecha(f, hoy())}</section>`;
}
