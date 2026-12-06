// Pacientes: ficha (anexo C), criterios de inclusión, autorización, medicación, revisión e incidencias.
import { db, auditar, siguiente } from '../db.js';
import { html, raw, campo, modal, acciones, toast, hoy, ff, ffh, ahora, uid, sinTildes } from '../util.js';
import { sesion } from '../auth.js';
import * as P from '../pnt.js';
import { posologia, fraccionada, sumaTomas, buscarCN, recordarMedicamento, formaDesdeCima, seIncluye } from '../modelo.js';
import { leerCodigo, capturarSeparador } from '../gs1.js';
import * as I from '../impresion.js';

export async function render(el, [id]) {
  if (id === 'nuevo') {
    const p = await editarDatos(null);
    location.replace(p ? `#/pacientes/${p.id}` : '#/pacientes');
    return;
  }
  return id ? ficha(el, id) : lista(el);
}

// ---------- Listado ----------
async function lista(el) {
  const [pacs, spds, centros] = await Promise.all([db.todos('pacientes'), db.todos('spd'), db.todos('centros')]);
  const centro = Object.fromEntries(centros.map(c => [c.id, c.nombre]));
  const ultimo = {};
  for (const s of spds) if (!['anulado', 'noapto'].includes(s.estado) && (!ultimo[s.pacienteId] || s.hasta > ultimo[s.pacienteId])) ultimo[s.pacienteId] = s.hasta;
  let q = '', filtro = 'activos';
  el.innerHTML = html`<header class="cab"><h1>Pacientes</h1><div class="cab-acc"><a class="btn" href="#/pacientes/nuevo">Nuevo paciente</a></div></header>
    <div class="barra"><input type="search" id="q" placeholder="Buscar por nombre, DNI o nº de ficha" aria-label="Buscar paciente">
      <select id="filtro" aria-label="Filtro"><option value="activos">En el servicio</option><option value="baja">De baja</option><option value="todos">Todos</option></select></div>
    <div id="tabla"></div>`;
  const pinta = () => {
    const filas = pacs.filter(p => (filtro === 'todos' || (filtro === 'baja') === (p.estado === 'baja')) && (!q || sinTildes(`${p.nombre} ${p.dni} ${p.ficha}`).includes(q)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
    el.querySelector('#tabla').innerHTML = filas.length ? html`<table class="tabla"><thead><tr><th>Ficha</th><th>Paciente</th><th>Tipo</th><th>Teléfono</th><th>Autorización</th><th>SPD hasta</th></tr></thead><tbody>
      ${filas.map(p => html`<tr><td>${p.ficha}</td><td><a href="#/pacientes/${p.id}"><b>${p.nombre}</b></a>${p.estado === 'baja' ? html` <span class="insignia neutro">Baja</span>` : ''}</td>
        <td>${p.tipo === 'centro' ? (centro[p.centroId] || 'Centro') : 'Ambulatorio'}</td><td>${p.telefono}</td>
        <td>${p.tipo === 'centro' ? html`<span class="suave">Por el centro</span>` : p.autorizacion?.firmada ? html`<span class="insignia ok">Firmada</span>` : html`<span class="insignia aviso">Pendiente</span>`}</td>
        <td>${ultimo[p.id] ? ff(ultimo[p.id]) : html`<span class="suave">—</span>`}</td></tr>`)}
      </tbody></table>` : html`<p class="vacio">${pacs.length ? 'Ningún paciente coincide con la búsqueda.' : 'Todavía no hay pacientes. Empieza dando de alta el primero.'}</p>`;
  };
  el.querySelector('#q').oninput = e => { q = sinTildes(e.target.value.trim()); pinta(); };
  el.querySelector('#filtro').onchange = e => { filtro = e.target.value; pinta(); };
  pinta();
}

// ---------- Datos del paciente (anexo C, primera página) ----------
async function editarDatos(p) {
  const centros = (await db.todos('centros')).filter(c => !c.baja);
  const v = p || { tipo: 'ambulatorio' };
  const d = await modal({
    titulo: p ? 'Datos del paciente' : 'Nuevo paciente', ancho: '760px', aceptar: p ? 'Guardar' : 'Dar de alta',
    cuerpo: html`<div class="rejilla">
      ${campo('Nombre y apellidos', 'nombre', v.nombre, { req: true, clase: 'c2' })}
      ${campo('Fecha de nacimiento', 'nacimiento', v.nacimiento, { tipo: 'date' })}
      ${campo('DNI', 'dni', v.dni)}
      ${campo('Nº Seguridad Social', 'nss', v.nss)}
      ${campo('Tipo de paciente', 'tipo', v.tipo, { tipo: 'select', opciones: [['ambulatorio', 'Ambulatorio'], ['centro', 'Institucionalizado (centro)']] })}
      ${campo('Centro sociosanitario', 'centroId', v.centroId, { tipo: 'select', clase: 'c2', opciones: [['', '—'], ...centros.map(c => [c.id, c.nombre])], ayuda: centros.length ? '' : 'Da de alta el centro en «Centros sociosanitarios».' })}
      ${campo('Dirección', 'direccion', v.direccion, { clase: 'c2' })}
      ${campo('Población', 'poblacion', v.poblacion)}
      ${campo('Código postal', 'cp', v.cp)}
      ${campo('Teléfono', 'telefono', v.telefono, { tipo: 'tel' })}
      ${campo('Otro teléfono', 'telefono2', v.telefono2, { tipo: 'tel' })}
      ${campo('Email', 'email', v.email, { tipo: 'email', clase: 'c2' })}
    </div>
    <fieldset><legend>Responsable de la medicación (si no es el propio paciente)</legend><div class="rejilla">
      ${campo('Nombre y apellidos', 'responsable', v.responsable, { clase: 'c2' })}
      ${campo('DNI', 'responsableDni', v.responsableDni)}
    </div></fieldset>
    <fieldset><legend>Familiar próximo</legend><div class="rejilla">
      ${campo('Nombre', 'familiar', v.familiar, { clase: 'c2' })}
      ${campo('Teléfono', 'familiarTel', v.familiarTel, { tipo: 'tel' })}
      ${campo('Email', 'familiarEmail', v.familiarEmail, { tipo: 'email' })}
    </div></fieldset>
    <fieldset><legend>Médico de cabecera</legend><div class="rejilla">
      ${campo('Nombre', 'medico', v.medico, { clase: 'c2' })}
      ${campo('Teléfono', 'medicoTel', v.medicoTel, { tipo: 'tel' })}
      ${campo('Email', 'medicoEmail', v.medicoEmail, { tipo: 'email' })}
    </div></fieldset>
    ${campo('Enfermedades crónicas', 'cronicas', v.cronicas, { tipo: 'area', filas: 2 })}
    ${campo('Alergias e intolerancias', 'alergias', v.alergias, { tipo: 'area', filas: 2, ayuda: 'Pregunta siempre por alergias a medicamentos y al látex. Se muestran en la hoja de trabajo.' })}
    ${campo('Observaciones', 'observaciones', v.observaciones, { tipo: 'area', filas: 2 })}`,
    validar: x => x.tipo === 'centro' && !x.centroId ? 'Elige el centro sociosanitario del paciente.' : null,
  });
  if (!d) return null;
  if (d.tipo !== 'centro') d.centroId = '';
  if (p) {
    Object.assign(p, d);
    await db.put('pacientes', p);
    auditar('Datos de paciente modificados', `Ficha ${p.ficha}`);
    return p;
  }
  const nuevo = { id: uid(), ficha: await siguiente('ficha'), alta: hoy(), estado: 'activo', meds: [], incidencias: [], cambios: [], revisiones: [], criterios: [], autorizacion: {}, ...d };
  await db.put('pacientes', nuevo);
  auditar('Alta de paciente', `Ficha ${nuevo.ficha}`);
  return nuevo;
}

// ---------- Medicamento ----------
function cuerpoMed(m) {
  const acond = m.acond || 'si';
  return html`
    <div class="caja info"><label class="campo"><span>Lector de códigos</span>
      <input name="_lectura" placeholder="Pasa el envase por el lector, o escribe el código nacional y pulsa Intro" autocomplete="off"></label>
      <small id="lectura-msg">Rellena el código nacional y, si se conoce, el nombre.</small></div>
    <div class="rejilla">
      ${campo('Código nacional', 'cn', m.cn, { attrs: 'inputmode="numeric" pattern="[0-9]{6}" maxlength="6" title="6 cifras"' })}
      ${campo('Medicamento', 'nombre', m.nombre, { req: true, clase: 'c3' })}
      ${campo('Forma farmacéutica', 'forma', m.forma, { tipo: 'select', req: true, clase: 'c2', opciones: [['', '—'], ...P.FORMAS.map(f => f.n)] })}
      ${campo('Dosis', 'dosis', m.dosis, { attrs: 'placeholder="20 mg"' })}
      ${campo('Vía', 'via', m.via ?? 'Oral')}
    </div>
    <fieldset><legend>Posología</legend>
      <div class="tomas">${P.TOMAS.map(([k, t]) => campo(t, k, m[k] ?? 0, { tipo: 'number', attrs: 'min="0" max="20" step="0.25"' }))}
        <div class="dias"><span>Días</span><div>${P.DIAS.map((d, i) => html`<label class="dia"><input type="checkbox" name="dia${i}"${!m.dias || m.dias[i] ? raw(' checked') : ''}><span>${d}</span></label>`)}</div></div></div>
      ${campo('Pauta en texto (opcional)', 'pauta', m.pauta, { ayuda: 'Para lo que no encaja en las cuatro tomas: «5 ml cada 8 h», «1 parche cada 72 h».' })}
      ${campo('Se toma a demanda o con horario irregular', 'demanda', m.demanda, { tipo: 'check' })}
    </fieldset>
    <fieldset><legend>¿Va dentro del dispositivo?</legend>
      <p class="caja aviso" id="forma-nota" hidden></p>
      <div class="opciones">
        <label><input type="radio" name="acond" value="si"${acond === 'si' ? raw(' checked') : ''}> Sí</label>
        <label><input type="radio" name="acond" value="prec"${acond === 'prec' ? raw(' checked') : ''}> Sí, con precauciones</label>
        <label><input type="radio" name="acond" value="no"${acond === 'no' ? raw(' checked') : ''}> No (va en la etiqueta de no incluidos)</label>
      </div>
      <div id="bloque-no">${campo('Motivo', 'motivo', m.motivo, { tipo: 'select', opciones: [['', '—'], ...P.MOTIVOS_NO] })}</div>
      <div id="bloque-prec" class="lista-checks">${P.PRECAUCIONES.map(x => html`<label class="check"><input type="checkbox" data-grupo name="prec" value="${x.id}"${(m.prec || []).includes(x.id) ? raw(' checked') : ''}> <span>${x.t}</span></label>`)}</div>
      ${campo('Potencial de uso indebido o abuso (psicótropo, estupefaciente)', 'controlado', m.controlado, { tipo: 'check' })}
      ${campo('Decisión del farmacéutico y justificación', 'decision', m.decision, { tipo: 'area', filas: 2, ayuda: 'Obligatoria si se incluyen comprimidos partidos o medicamentos controlados. Solo se parten comprimidos ranurados y si no hay alternativa con la dosis prescrita.' })}
      ${campo('Aspecto físico (para la etiqueta)', 'aspecto', m.aspecto, { attrs: 'placeholder="Comprimido blanco, redondo, ranurado"' })}
    </fieldset>
    <fieldset><legend>Prescripción</legend><div class="rejilla">
      ${campo('Médico prescriptor', 'prescriptor', m.prescriptor, { clase: 'c2' })}
      ${campo('Patología', 'patologia', m.patologia, { clase: 'c2' })}
      ${campo('Fecha de prescripción', 'prescrito', m.prescrito, { tipo: 'date' })}
      ${campo('Inicio del tratamiento', 'inicio', m.inicio, { tipo: 'date' })}
      ${campo('Final del tratamiento', 'fin', m.fin, { tipo: 'date', ayuda: 'Vacío si es crónico' })}
    </div></fieldset>`;
}

function aMed(d, id) {
  const acond = d.demanda ? 'no' : d.acond;
  return {
    id: id || uid(), cn: d.cn, nombre: d.nombre, forma: d.forma, dosis: d.dosis, via: d.via,
    D: d.D || 0, A: d.A || 0, C: d.C || 0, N: d.N || 0, dias: P.DIAS.map((x, i) => !!d['dia' + i]),
    demanda: d.demanda, pauta: d.pauta, acond, motivo: acond === 'no' ? (d.motivo || 'Se toma a demanda o con horario irregular') : '',
    prec: acond === 'prec' ? d.prec : [], controlado: d.controlado, decision: d.decision, aspecto: d.aspecto,
    prescriptor: d.prescriptor, patologia: d.patologia, prescrito: d.prescrito, inicio: d.inicio, fin: d.fin,
  };
}

async function editarMed(m) {
  const d = await modal({
    titulo: m ? 'Medicamento' : 'Añadir medicamento', ancho: '820px', cuerpo: cuerpoMed(m || {}),
    alAbrir: (dlg, form) => {
      const msg = dlg.querySelector('#lectura-msg');
      const nota = dlg.querySelector('#forma-nota');
      const ver = () => {
        const a = form.acond.value;
        dlg.querySelector('#bloque-no').hidden = a !== 'no';
        dlg.querySelector('#bloque-prec').hidden = a !== 'prec';
      };
      const sugerir = cambiar => {
        const f = P.FORMAS.find(x => x.n === form.forma.value);
        nota.hidden = !f?.nota && f?.acond !== 'no';
        nota.textContent = f?.nota || (f?.acond === 'no' ? 'Según el anexo K, esta forma farmacéutica no se puede acondicionar en el dispositivo.' : '');
        if (cambiar && f) { form.acond.value = f.acond; ver(); }
      };
      const buscar = async cn => {
        form.cn.value = cn;
        msg.textContent = 'Buscando…';
        const r = await buscarCN(cn);
        if (!r) { msg.textContent = `C.N. ${cn}: no se ha encontrado el nombre. Escríbelo a mano.`; form.nombre.focus(); return; }
        form.nombre.value = r.nombre;
        if (r.dosis && !form.dosis.value) form.dosis.value = r.dosis;
        if (r.aspecto && !form.aspecto.value) form.aspecto.value = r.aspecto;
        const forma = r.forma || formaDesdeCima(r.formaCima);
        if (forma) { form.forma.value = forma; sugerir(true); }
        msg.textContent = r.origen === 'CIMA' ? `Datos de CIMA (AEMPS)${r.formaCima ? `: ${r.formaCima.toLowerCase()}` : ''}. Compruébalos con el envase.` : 'Datos de un uso anterior en esta farmacia.';
      };
      capturarSeparador(form._lectura);
      form._lectura.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const r = leerCodigo(form._lectura.value);
        form._lectura.value = '';
        if (!r?.cn) { msg.textContent = 'No se reconoce el código. Escribe el código nacional (6 cifras).'; return; }
        buscar(r.cn);
      });
      form.cn.addEventListener('change', () => { if (/^\d{6}$/.test(form.cn.value) && !form.nombre.value) buscar(form.cn.value); });
      form.forma.addEventListener('change', () => sugerir(true));
      form.addEventListener('change', e => { if (e.target.name === 'acond') ver(); });
      form.demanda.addEventListener('change', () => { if (form.demanda.checked) { form.acond.value = 'no'; form.motivo.value = P.MOTIVOS_NO[4]; ver(); } });
      sugerir(false); ver();
      (m ? form.nombre : form._lectura).focus();
    },
    validar: d => {
      const x = aMed(d);
      if (!x.dias.some(Boolean)) return 'Marca al menos un día de la semana.';
      if (!sumaTomas(x) && !x.pauta && !x.demanda) return 'Indica la posología: unidades por toma o una pauta en texto.';
      if (x.acond !== 'no' && !sumaTomas(x)) return 'Para incluirlo en el dispositivo hay que indicar las unidades de cada toma.';
      if (x.acond === 'no' && !d.demanda && !d.motivo) return 'Indica el motivo por el que no se acondiciona.';
      if (x.acond === 'prec' && !x.prec.length) return 'Marca al menos una medida de precaución.';
      if (x.acond !== 'no' && fraccionada(x) && !x.decision) return 'Hay comprimidos partidos. Justifica la decisión: comprimido ranurado y sin alternativa con la dosis prescrita.';
      if (x.acond !== 'no' && x.controlado && !x.decision) return 'Es un medicamento controlado. Documenta la decisión de incluirlo.';
      if (x.inicio && x.fin && x.fin < x.inicio) return 'El final del tratamiento es anterior al inicio.';
      return null;
    },
  });
  return d ? aMed(d, m?.id) : null;
}

const insigniaAcond = m => m.demanda ? html`<span class="insignia neutro">A demanda</span>`
  : m.acond === 'no' ? html`<span class="insignia neutro" title="${m.motivo}">Fuera del SPD</span>`
    : m.acond === 'prec' ? html`<span class="insignia aviso" title="${P.PRECAUCIONES.filter(x => (m.prec || []).includes(x.id)).map(x => x.corto).join(' · ')}">Con precauciones</span>`
      : html`<span class="insignia ok">En el SPD</span>`;

// ---------- Ficha ----------
async function ficha(el, id) {
  let p, spds, centro;
  const guardar = async (accion, detalle = '') => { await db.put('pacientes', p); if (accion) auditar(accion, `Ficha ${p.ficha}`, detalle); await pinta(); };
  const anota = t => { (p.cambios ||= []).unshift({ ts: ahora(), usuario: sesion.nombre, texto: t }); };
  const yo = () => ({ nombre: sesion.nombre });

  acciones(el, {
    editar: async () => { if (await editarDatos(p)) pinta(); },
    baja: async () => {
      const d = await modal({ titulo: 'Dar de baja en el servicio', aceptar: 'Dar de baja', peligro: true, ancho: '480px',
        cuerpo: html`<p>El paciente deja el servicio. Su ficha y sus registros se conservan.</p>${campo('Fecha', 'fecha', hoy(), { tipo: 'date', req: true })}${campo('Motivo', 'motivo', '', { req: true, attrs: 'placeholder="Abandono voluntario, fallecimiento, cambio de farmacia…"' })}` });
      if (!d) return;
      p.estado = 'baja'; p.bajaFecha = d.fecha; p.bajaMotivo = d.motivo; anota(`Baja en el servicio: ${d.motivo}`);
      await guardar('Baja de paciente', d.motivo);
    },
    reactivar: async () => { p.estado = 'activo'; p.bajaFecha = ''; p.bajaMotivo = ''; anota('Vuelve al servicio'); await guardar('Paciente reactivado'); },
    inclusion: async () => {
      const d = await modal({ titulo: 'Criterios de inclusión', ancho: '640px',
        cuerpo: html`<p class="suave">El SPD no es adecuado para todos los pacientes. La inclusión debe quedar justificada según el riesgo-beneficio.</p>
          <div class="lista-checks">${P.CRITERIOS.map(c => html`<label class="check"><input type="checkbox" data-grupo name="criterios" value="${c.id}"${p.criterios?.includes(c.id) ? raw(' checked') : ''}> <span>${c.t}</span></label>`)}</div>
          ${campo('Valoración riesgo-beneficio', 'justificacion', p.justificacion, { tipo: 'area', req: true, ayuda: 'Por qué el SPD beneficia a este paciente.' })}`,
        validar: x => x.criterios.length ? null : 'Marca al menos un criterio. Si no cumple ninguno, el paciente no debe incluirse.' });
      if (!d) return;
      p.criterios = d.criterios; p.justificacion = d.justificacion; p.evaluadoPor = sesion.nombre; p.evaluadoFecha = hoy();
      await guardar('Criterios de inclusión evaluados');
    },
    firma: async () => {
      const a = p.autorizacion || {};
      const d = await modal({ titulo: 'Autorización firmada (anexo B1)', ancho: '520px',
        cuerpo: html`<p class="suave">Anota aquí que el paciente o su representante ha firmado el papel. Una copia es para él y otra se archiva en la farmacia.</p>
          ${campo('Fecha de la firma', 'fecha', a.fecha || hoy(), { tipo: 'date', req: true })}
          ${campo('¿Deja la medicación en depósito en la farmacia?', 'deposito', a.deposito || 'si', { tipo: 'select', opciones: [['si', 'Sí'], ['no', 'No, se lleva el sobrante a casa']] })}
          ${campo('Importe del servicio del que se le ha informado', 'importe', a.importe, { attrs: 'placeholder="Por ejemplo, gratuito o 10 € al mes"' })}
          ${campo('La autorización está firmada por ambas partes y archivada', 'firmada', a.firmada ?? true, { tipo: 'check' })}` });
      if (!d) return;
      p.autorizacion = d; anota(d.firmada ? `Autorización firmada el ${ff(d.fecha)}` : 'Autorización pendiente de firma');
      await guardar('Autorización del paciente', d.firmada ? 'firmada' : 'pendiente');
    },
    b1: async () => I.previa('Anexo B1 · Autorización', I.autorizacionB1(p, await I.datosFarmacia())),
    med: async ({ id: mid }) => {
      const actual = mid ? p.meds.find(m => m.id === mid) : null;
      const m = await editarMed(actual);
      if (!m) return;
      if (actual) {
        const antes = `${posologia(actual)}${seIncluye(actual) ? '' : ' (fuera del SPD)'}`, ahoraT = `${posologia(m)}${seIncluye(m) ? '' : ' (fuera del SPD)'}`;
        p.meds[p.meds.indexOf(actual)] = m;
        anota(antes === ahoraT && actual.nombre === m.nombre ? `Modificado ${m.nombre}` : `Modificado ${m.nombre}: ${antes} → ${ahoraT}`);
      } else { p.meds.push(m); anota(`Añadido ${m.nombre} ${m.dosis || ''}: ${posologia(m)}${seIncluye(m) ? '' : ' (fuera del SPD)'}`); }
      p.pendienteRevision = true;
      await recordarMedicamento(m);
      await guardar('Medicación modificada', m.cn ? `C.N. ${m.cn}` : m.nombre);
    },
    medFin: async ({ id: mid }) => {
      const m = p.meds.find(x => x.id === mid);
      const d = await modal({ titulo: `Finalizar ${m.nombre}`, ancho: '460px', aceptar: 'Finalizar',
        cuerpo: html`${campo('Último día de tratamiento', 'fin', hoy(), { tipo: 'date', req: true })}${campo('Motivo', 'motivo', '', { attrs: 'placeholder="Suspendido por el médico, fin de tratamiento…"' })}` });
      if (!d) return;
      m.fin = d.fin; anota(`Finalizado ${m.nombre} el ${ff(d.fin)}${d.motivo ? `: ${d.motivo}` : ''}`); p.pendienteRevision = true;
      await guardar('Medicamento finalizado', m.cn ? `C.N. ${m.cn}` : m.nombre);
    },
    fichaC: async () => I.previa('Anexo C · Ficha del paciente', I.fichaC(p, await I.datosFarmacia())),
    hojaI: async () => I.previa('Anexo I · Tratamiento para el paciente', I.hojaI(p, await I.datosFarmacia(), yo())),
    revision: async () => {
      (p.revisiones ||= []).unshift({ ts: ahora(), usuario: sesion.nombre });
      p.pendienteRevision = false; anota('Tratamiento revisado');
      await guardar('Revisión del tratamiento');
      toast('Revisión registrada');
    },
    incid: async ({ id: iid }) => {
      const act = iid ? p.incidencias.find(x => x.id === iid) : null;
      const v = act || { fecha: hoy() };
      const d = await modal({ titulo: act ? 'Incidencia' : 'Nueva incidencia', ancho: '640px',
        cuerpo: html`<div class="rejilla">${campo('Fecha', 'fecha', v.fecha, { tipo: 'date', req: true })}
          ${campo('Tipo', 'tipo', v.tipo, { tipo: 'select', clase: 'c3', req: true, opciones: [['', '—'], ...P.TIPOS_INCIDENCIA] })}
          ${campo('Medicamento', 'medId', v.medId, { tipo: 'select', clase: 'c4', opciones: [['', 'General, no ligada a un medicamento'], ...p.meds.map(m => [m.id, m.nombre])] })}</div>
          ${campo('Descripción', 'texto', v.texto, { tipo: 'area', req: true })}
          ${campo('Actuación y resolución', 'resolucion', v.resolucion, { tipo: 'area', filas: 2 })}
          ${campo('Hay que comunicarla al médico (anexo E)', 'medico', v.medico, { tipo: 'check' })}
          ${campo('Resuelta', 'cerrada', v.cerrada, { tipo: 'check' })}` });
      if (!d) return;
      d.med = p.meds.find(m => m.id === d.medId)?.nombre || '';
      if (act) Object.assign(act, d); else p.incidencias.unshift({ id: uid(), usuario: sesion.nombre, ...d });
      if (!act) anota(`Incidencia: ${d.tipo}`);
      await guardar(act ? 'Incidencia modificada' : 'Incidencia registrada', d.tipo);
    },
    cartaD: async () => {
      I.previa('Anexo D · Carta de presentación al médico', I.cartaD(p, await I.datosFarmacia(), yo()));
      if (!p.cartaMedico) { p.cartaMedico = hoy(); anota('Preparada la carta de presentación al médico (anexo D)'); await db.put('pacientes', p); auditar('Carta al médico (anexo D)', `Ficha ${p.ficha}`); }
    },
    cartaE: async () => {
      const lista = p.incidencias.filter(i => i.medico && !i.cerrada);
      if (!lista.length) { toast('No hay incidencias abiertas marcadas para comunicar al médico.', 'aviso'); return; }
      I.previa('Anexo E · Incidencias para el médico', I.cartaE(p, lista, await I.datosFarmacia(), yo()));
      auditar('Carta de incidencias al médico (anexo E)', `Ficha ${p.ficha}`);
    },
  });

  async function pinta() {
    p = await db.get('pacientes', id);
    if (!p) { el.innerHTML = html`<p class="vacio">Este paciente no existe. <a href="#/pacientes">Volver</a></p>`; return; }
    spds = (await db.todos('spd')).filter(s => s.pacienteId === id).sort((a, b) => b.desde.localeCompare(a.desde));
    centro = p.centroId ? await db.get('centros', p.centroId) : null;
    const h = hoy();
    const vig = p.meds.filter(m => !m.fin || m.fin >= h), pas = p.meds.filter(m => m.fin && m.fin < h);
    const baja = p.estado === 'baja';
    const dato = (t, v) => v ? html`<div><dt>${t}</dt><dd>${v}</dd></div>` : '';
    const ultRev = p.revisiones?.[0];
    el.innerHTML = html`
      <p class="miga"><a href="#/pacientes">Pacientes</a> ›</p>
      <header class="cab"><div><p class="sobre">Ficha nº ${p.ficha} · alta el ${ff(p.alta)}${centro ? html` · <a href="#/centros/${centro.id}">${centro.nombre}</a>` : ''}</p>
        <h1>${p.nombre} ${baja ? html`<span class="insignia neutro">Baja desde ${ff(p.bajaFecha)}</span>` : ''}</h1></div>
        <div class="cab-acc">${baja ? html`<button class="btn sec" data-a="reactivar">Volver a incluir</button>` : html`<a class="btn" href="#/spd/nueva/${p.id}">Nueva hoja de trabajo</a>`}
          <button class="btn sec" data-a="editar">Editar datos</button>${baja ? '' : html`<button class="btn sec" data-a="baja">Dar de baja</button>`}</div></header>
      ${p.alergias ? html`<div class="caja error"><b>Alergias e intolerancias:</b> ${p.alergias}</div>` : html`<div class="caja aviso">No constan alergias. Pregunta por alergias a medicamentos y al látex y anótalo en la ficha (aunque sea «ninguna conocida»).</div>`}

      <section class="tarjeta"><h2>Datos</h2><dl class="datos">
        ${dato('Nacimiento', ff(p.nacimiento))}${dato('DNI', p.dni)}${dato('Nº SS', p.nss)}${dato('Teléfonos', [p.telefono, p.telefono2].filter(Boolean).join(' · '))}${dato('Email', p.email)}
        ${dato('Dirección', [p.direccion, p.cp, p.poblacion].filter(Boolean).join(', '))}${dato('Responsable de la medicación', [p.responsable, p.responsableDni].filter(Boolean).join(' · '))}
        ${dato('Familiar próximo', [p.familiar, p.familiarTel, p.familiarEmail].filter(Boolean).join(' · '))}${dato('Médico de cabecera', [p.medico, p.medicoTel, p.medicoEmail].filter(Boolean).join(' · '))}
        ${dato('Enfermedades crónicas', p.cronicas)}${dato('Observaciones', p.observaciones)}</dl></section>

      <section class="tarjeta"><h2>Inclusión y autorización</h2>
        ${p.criterios?.length ? html`<ul class="hechos">${P.CRITERIOS.filter(c => p.criterios.includes(c.id)).map(c => html`<li>${c.t}</li>`)}</ul>
          <p><b>Valoración:</b> ${p.justificacion} <span class="suave">· ${p.evaluadoPor}, ${ff(p.evaluadoFecha)}</span></p>`
          : html`<div class="caja aviso">Falta la evaluación documentada de los criterios de inclusión.</div>`}
        ${p.tipo === 'centro' ? html`<p class="suave">Paciente institucionalizado: la autorización la firma el responsable del centro (anexo B2)${centro ? html`, en la ficha de <a href="#/centros/${centro.id}">${centro.nombre}</a>` : ''}.</p>`
          : html`<p>Autorización (anexo B1): ${p.autorizacion?.firmada ? html`<span class="insignia ok">Firmada el ${ff(p.autorizacion.fecha)}</span> · Medicación en depósito: ${p.autorizacion.deposito === 'si' ? 'sí' : 'no'}${p.autorizacion.importe ? html` · Importe informado: ${p.autorizacion.importe}` : ''}` : html`<span class="insignia aviso">Pendiente de firma</span>`}</p>`}
        <div class="fila-acc"><button class="btn sec" data-a="inclusion">${p.criterios?.length ? 'Revisar criterios' : 'Evaluar criterios'}</button>
          ${p.tipo === 'centro' ? '' : html`<button class="btn sec" data-a="b1">Imprimir autorización</button><button class="btn sec" data-a="firma">Anotar la firma</button>`}</div>
      </section>

      <section class="tarjeta"><h2>Medicación <span class="cuenta">${vig.length}</span></h2>
        ${vig.length ? html`<table class="tabla"><thead><tr><th>Medicamento</th><th>Posología <small>D - A - C - N</small></th><th>Vía</th><th>Dispositivo</th><th>Tratamiento</th><th></th></tr></thead><tbody>
          ${vig.map(m => html`<tr><td><b>${m.nombre}</b> ${m.dosis}<br><small class="suave">${m.cn ? html`C.N. ${m.cn} · ` : ''}${m.forma}${m.patologia ? html` · ${m.patologia}` : ''}</small></td>
            <td>${posologia(m)}${fraccionada(m) ? html` <span class="insignia aviso">Partido</span>` : ''}${m.controlado ? html` <span class="insignia aviso">Controlado</span>` : ''}</td><td>${m.via}</td><td>${insigniaAcond(m)}</td>
            <td>${m.inicio ? ff(m.inicio) : ''}${m.fin ? html` a ${ff(m.fin)}` : html` <span class="suave">crónico</span>`}</td>
            <td class="acc"><button class="btn mini sec" data-a="med" data-id="${m.id}">Editar</button><button class="btn mini sec" data-a="medFin" data-id="${m.id}">Finalizar</button></td></tr>`)}
          </tbody></table>` : html`<p class="vacio">Sin medicación. Añade los medicamentos de la entrevista inicial, separando los que van en el dispositivo de los que no.</p>`}
        ${pas.length ? html`<details><summary>Tratamientos finalizados (${pas.length})</summary><ul class="hechos">${pas.map(m => html`<li>${m.nombre} ${m.dosis} · ${posologia(m)} · hasta el ${ff(m.fin)} <button class="btn mini sec" data-a="med" data-id="${m.id}">Editar</button></li>`)}</ul></details>` : ''}
        <div class="fila-acc"><button class="btn" data-a="med">Añadir medicamento</button><button class="btn sec" data-a="fichaC">Imprimir ficha (anexo C)</button><button class="btn sec" data-a="hojaI">Hoja para el paciente (anexo I)</button></div>
      </section>

      <section class="tarjeta"><h2>Revisión del tratamiento e incidencias</h2>
        ${p.pendienteRevision ? html`<div class="caja aviso">La medicación ha cambiado desde la última revisión. Revisa duplicidades, dosis, formas farmacéuticas, interacciones, intervalos y contraindicaciones.</div>` : ''}
        <p>${ultRev ? html`Última revisión: ${ffh(ultRev.ts)}, ${ultRev.usuario}.` : 'Todavía no se ha registrado ninguna revisión del tratamiento.'}
          ${p.cartaMedico ? html` Carta de presentación al médico: ${ff(p.cartaMedico)}.` : html` <span class="insignia aviso">Falta la carta de presentación al médico</span>`}</p>
        ${p.incidencias?.length ? html`<table class="tabla"><thead><tr><th>Fecha</th><th>Incidencia</th><th>Actuación</th><th>Estado</th><th></th></tr></thead><tbody>
          ${p.incidencias.map(i => html`<tr><td>${ff(i.fecha)}</td><td><b>${i.tipo}</b>${i.med ? html` · ${i.med}` : ''}<br>${i.texto}</td><td>${i.resolucion}</td>
            <td>${i.cerrada ? html`<span class="insignia ok">Resuelta</span>` : html`<span class="insignia aviso">Abierta</span>`}${i.medico ? html` <span class="insignia info">Médico</span>` : ''}</td>
            <td class="acc"><button class="btn mini sec" data-a="incid" data-id="${i.id}">Editar</button></td></tr>`)}</tbody></table>` : ''}
        <div class="fila-acc"><button class="btn sec" data-a="revision">Registrar revisión hecha</button><button class="btn sec" data-a="incid">Nueva incidencia</button>
          <button class="btn sec" data-a="cartaD">Carta de presentación (anexo D)</button><button class="btn sec" data-a="cartaE">Carta de incidencias (anexo E)</button></div>
      </section>

      <section class="tarjeta"><h2>Dispositivos SPD <span class="cuenta">${spds.length}</span></h2>
        ${spds.length ? html`<table class="tabla"><thead><tr><th>Nº SPD</th><th>Periodo</th><th>Caducidad</th><th>Estado</th><th>Elaborado</th><th>Verificado</th></tr></thead><tbody>
          ${spds.slice(0, 30).map(s => html`<tr><td><a href="#/spd/${s.id}"><b>${s.num}</b></a></td><td>${ff(s.desde)} a ${ff(s.hasta)}</td><td>${ff(s.caducidad)}</td>
            <td><span class="insignia ${P.ESTADOS_SPD[s.estado].c}">${P.ESTADOS_SPD[s.estado].t}</span></td><td>${s.elaborador?.nombre}</td><td>${s.verif?.nombre}</td></tr>`)}</tbody></table>` : html`<p class="suave">Todavía no se le ha preparado ningún dispositivo.</p>`}
      </section>

      <section class="tarjeta"><h2>Seguimiento</h2>
        ${p.cambios?.length ? html`<ul class="historial">${p.cambios.slice(0, 40).map(c => html`<li><time>${ffh(c.ts)}</time><span>${c.texto}</span><small>${c.usuario}</small></li>`)}</ul>` : html`<p class="suave">Sin cambios registrados.</p>`}
      </section>`;
  }
  await pinta();
}
