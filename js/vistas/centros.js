// Centros sociosanitarios: convenio (anexo L), autorización (anexo B2), residentes, entregas y comunicaciones.
import { db, auditar } from '../db.js';
import { html, raw, campo, modal, acciones, toast, hoy, ff, ffh, ahora, uid, sumarAnios, horaActual } from '../util.js';
import { sesion, pedirFirma } from '../auth.js';
import * as I from '../impresion.js';

export async function render(el, [id]) {
  if (id === 'nuevo') { const c = await editar(null); location.replace(c ? `#/centros/${c.id}` : '#/centros'); return; }
  return id ? detalle(el, id) : lista(el);
}

async function editar(c) {
  const v = c || { deposito: 'si' };
  const d = await modal({
    titulo: c ? 'Datos del centro' : 'Nuevo centro sociosanitario', ancho: '760px',
    cuerpo: html`<div class="rejilla">
      ${campo('Nombre del centro', 'nombre', v.nombre, { req: true, clase: 'c2' })}
      ${campo('Teléfono', 'telefono', v.telefono, { tipo: 'tel' })}
      ${campo('Email', 'email', v.email, { tipo: 'email' })}
      ${campo('Dirección', 'direccion', v.direccion, { clase: 'c2' })}
      ${campo('Población', 'poblacion', v.poblacion)}
      ${campo('Provincia', 'provincia', v.provincia)}
      ${campo('Responsable del centro', 'responsable', v.responsable, { clase: 'c2' })}
      ${campo('DNI del responsable', 'responsableDni', v.responsableDni)}
      <span></span>
      ${campo('Interlocutor para cambios e incidencias', 'interlocutor', v.interlocutor, { clase: 'c2' })}
      ${campo('Vía de comunicación (siempre por escrito)', 'via', v.via, { clase: 'c2', attrs: 'placeholder="Correo electrónico, hoja firmada…"' })}
    </div>
    <fieldset><legend>Documentos firmados</legend><div class="rejilla">
      ${campo('Convenio firmado (anexo L)', 'convenioFecha', v.convenioFecha, { tipo: 'date', clase: 'c2', ayuda: 'Vigencia anual prorrogable.' })}
      ${campo('Autorización firmada (anexo B2)', 'autorizacionFecha', v.autorizacionFecha, { tipo: 'date', clase: 'c2' })}
      ${campo('Medicación en depósito en la farmacia', 'deposito', v.deposito, { tipo: 'select', clase: 'c2', opciones: [['si', 'Sí'], ['no', 'No']] })}
    </div>
    ${campo('Procedimientos y acuerdos de entrega', 'procedimientos', v.procedimientos, { tipo: 'area', ayuda: 'Transporte, control de temperatura, horarios, quién recibe. Si se elabora en el centro: responsabilidades y procedimientos aprobados por el farmacéutico. Se imprime con el convenio.' })}</fieldset>`,
  });
  if (!d) return null;
  if (c) { Object.assign(c, d); await db.put('centros', c); auditar('Centro modificado', c.nombre); return c; }
  const nuevo = { id: uid(), alta: hoy(), comunicaciones: [], ...d };
  await db.put('centros', nuevo); auditar('Alta de centro', nuevo.nombre);
  return nuevo;
}

async function lista(el) {
  const [centros, pacs] = await Promise.all([db.todos('centros'), db.todos('pacientes')]);
  el.innerHTML = html`<header class="cab"><div><h1>Centros sociosanitarios</h1><p class="suave">Elaboración a pacientes institucionalizados.</p></div>
    <div class="cab-acc"><a class="btn" href="#/centros/nuevo">Nuevo centro</a></div></header>
    ${centros.length ? html`<table class="tabla"><thead><tr><th>Centro</th><th>Población</th><th>Residentes en SPD</th><th>Convenio</th><th>Autorización</th></tr></thead><tbody>
      ${centros.sort((a, b) => a.nombre.localeCompare(b.nombre)).map(c => html`<tr><td><a href="#/centros/${c.id}"><b>${c.nombre}</b></a></td><td>${c.poblacion}</td>
        <td>${pacs.filter(p => p.centroId === c.id && p.estado !== 'baja').length}</td>
        <td>${c.convenioFecha ? ff(c.convenioFecha) : html`<span class="insignia aviso">Pendiente</span>`}</td><td>${c.autorizacionFecha ? ff(c.autorizacionFecha) : html`<span class="insignia aviso">Pendiente</span>`}</td></tr>`)}</tbody></table>`
      : html`<p class="vacio">No hay centros. Si solo atiendes a pacientes ambulatorios, no necesitas esta sección.</p>`}`;
}

async function detalle(el, id) {
  let c, residentes, pendientes, entregas;
  acciones(el, {
    editar: async () => { if (await editar(c)) pinta(); },
    impL: async () => I.previa('Anexo L · Convenio', I.convenioL(c, await I.datosFarmacia())),
    impB2: async () => I.previa('Anexo B2 · Autorización del centro', I.autorizacionB2(c, residentes, await I.datosFarmacia())),
    entregar: async () => {
      if (!pendientes.length) return;
      const d = await modal({ titulo: `Entrega a ${c.nombre}`, ancho: '720px', aceptar: 'Continuar y firmar',
        cuerpo: html`<p class="suave">Dispositivos verificados que se entregan:</p>
          <div class="lista-checks">${pendientes.map(s => html`<label class="check"><input type="checkbox" data-grupo name="spds" value="${s.id}" checked> <span><b>${s.num}</b> · ${s.paciente} · ${ff(s.desde)} a ${ff(s.hasta)}</span></label>`)}</div>
          <div class="rejilla">${campo('Fecha', 'fecha', hoy(), { tipo: 'date', req: true })}${campo('Hora', 'hora', horaActual(), { tipo: 'time', req: true })}
            ${campo('Transporte', 'transporte', '', { tipo: 'select', clase: 'c2', req: true, opciones: [['', '—'], ['Personal de la farmacia', 'Personal de la farmacia'], ['Empresa de transporte con contrato', 'Empresa de transporte con contrato']] })}
            ${campo('Temperatura durante el transporte (ºC)', 'temp', null, { tipo: 'number', attrs: 'step="0.1"', clase: 'c2', ayuda: 'Como mínimo, un control.' })}
            ${campo('Quién recibe en el centro', 'receptor', c.interlocutor, { req: true, clase: 'c2' })}</div>
          ${campo('Se entregan los prospectos', 'prospectos', true, { tipo: 'check' })}
          ${campo('Observaciones', 'obs', '', { tipo: 'area', filas: 2 })}`,
        validar: x => x.spds.length ? null : 'Marca al menos un dispositivo.' });
      if (!d) return;
      const f = await pedirFirma({ titulo: 'Firmar la entrega', texto: `Entregas ${d.spds.length} dispositivos a ${c.nombre}.` });
      if (!f) return;
      const elegidos = pendientes.filter(s => d.spds.includes(s.id));
      const e = { id: uid(), centroId: c.id, fecha: d.fecha, hora: d.hora, transporte: d.transporte, temp: d.temp, receptor: d.receptor, prospectos: d.prospectos, obs: d.obs,
        spds: elegidos.map(s => s.id), desde: elegidos.map(s => s.desde).sort()[0], hasta: elegidos.map(s => s.hasta).sort().pop(), usuario: f.nombre, ts: ahora() };
      await db.put('entregas', e);
      for (const s of elegidos) {
        s.entrega = { fecha: d.fecha, recoge: `${d.receptor} (${c.nombre})`, anterior: 'centro', cambios: 'no', obs: d.obs, prospectos: d.prospectos, id: f.id, nombre: f.nombre, ts: e.ts, entregaId: e.id };
        s.estado = 'entregado';
        await db.put('spd', s);
      }
      auditar('Entrega a centro', c.nombre, `${elegidos.length} dispositivos`);
      await pinta();
      I.previa('Entrega a centro sociosanitario', I.albaran(e, c, elegidos, await I.datosFarmacia()));
    },
    albaran: async ({ id: eid }) => {
      const e = entregas.find(x => x.id === eid);
      const spds = (await db.todos('spd')).filter(s => e.spds.includes(s.id));
      I.previa('Entrega a centro sociosanitario', I.albaran(e, c, spds, await I.datosFarmacia()));
    },
    comunicacion: async () => {
      const d = await modal({ titulo: 'Comunicación recibida del centro', ancho: '620px',
        cuerpo: html`<p class="suave">Cambios de medicación, incidencias y bajas deben llegar por escrito y archivarse en la farmacia.</p>
          <div class="rejilla">${campo('Fecha', 'fecha', hoy(), { tipo: 'date', req: true })}${campo('De quién', 'de', c.interlocutor, { req: true })}
            ${campo('Paciente', 'pacienteId', '', { tipo: 'select', clase: 'c2', opciones: [['', 'Varios o ninguno'], ...residentes.map(p => [p.id, p.nombre])] })}</div>
          ${campo('Qué comunica', 'texto', '', { tipo: 'area', req: true })}
          ${campo('Recibida por escrito y archivada', 'escrito', true, { tipo: 'check' })}` });
      if (!d) return;
      (c.comunicaciones ||= []).unshift({ ...d, id: uid(), ts: ahora(), usuario: sesion.nombre, paciente: residentes.find(p => p.id === d.pacienteId)?.nombre || '' });
      await db.put('centros', c);
      if (d.pacienteId) {
        const p = await db.get('pacientes', d.pacienteId);
        (p.cambios ||= []).unshift({ ts: ahora(), usuario: sesion.nombre, texto: `Comunicación del centro (${d.de}): ${d.texto}` });
        p.pendienteRevision = true;
        await db.put('pacientes', p);
      }
      auditar('Comunicación de centro', c.nombre);
      await pinta();
      if (d.pacienteId) toast('Anotado en la ficha del paciente. Actualiza su medicación si ha cambiado.', 'aviso');
    },
  });

  async function pinta() {
    c = await db.get('centros', id);
    if (!c) { el.innerHTML = html`<p class="vacio">Este centro no existe. <a href="#/centros">Volver</a></p>`; return; }
    const [pacs, spds, ents] = await Promise.all([db.todos('pacientes'), db.todos('spd'), db.todos('entregas')]);
    residentes = pacs.filter(p => p.centroId === id && p.estado !== 'baja').sort((a, b) => a.nombre.localeCompare(b.nombre));
    const ids = new Set(residentes.map(p => p.id));
    pendientes = spds.filter(s => ids.has(s.pacienteId) && s.estado === 'verificado').sort((a, b) => a.paciente.localeCompare(b.paciente));
    entregas = ents.filter(e => e.centroId === id).sort((a, b) => b.ts.localeCompare(a.ts));
    const dato = (t, v) => v ? html`<div><dt>${t}</dt><dd>${v}</dd></div>` : '';
    el.innerHTML = html`<p class="miga"><a href="#/centros">Centros</a> ›</p>
      <header class="cab"><div><h1>${c.nombre}</h1><p class="suave">${[c.direccion, c.poblacion, c.provincia].filter(Boolean).join(', ')}</p></div>
        <div class="cab-acc"><button class="btn sec" data-a="editar">Editar datos</button></div></header>
      ${!c.convenioFecha ? html`<div class="caja aviso">Falta anotar el convenio firmado (anexo L). Es obligatorio para elaborar SPD a un centro.</div>` : ''}
      ${!c.autorizacionFecha ? html`<div class="caja aviso">Falta anotar la autorización firmada por el responsable del centro (anexo B2), con el listado de pacientes.</div>` : ''}
      ${!c.interlocutor || !c.via ? html`<div class="caja aviso">El centro debe indicar un interlocutor y la vía por la que comunicará cambios e incidencias.</div>` : ''}
      <section class="tarjeta"><h2>Datos y documentos</h2><dl class="datos">
        ${dato('Responsable', [c.responsable, c.responsableDni].filter(Boolean).join(' · '))}${dato('Teléfono', c.telefono)}${dato('Email', c.email)}
        ${dato('Interlocutor', [c.interlocutor, c.via].filter(Boolean).join(' · '))}
        ${dato('Convenio', c.convenioFecha ? `Firmado el ${ff(c.convenioFecha)}. Próxima prórroga: ${ff(proxima(c.convenioFecha))}` : '')}
        ${dato('Autorización', c.autorizacionFecha ? `Firmada el ${ff(c.autorizacionFecha)}` : '')}${dato('Procedimientos de entrega', c.procedimientos)}</dl>
        <div class="fila-acc"><button class="btn sec" data-a="impL">Imprimir convenio (anexo L)</button><button class="btn sec" data-a="impB2">Imprimir autorización y listado (anexo B2)</button></div></section>
      <section class="tarjeta"><h2>Residentes en el servicio <span class="cuenta">${residentes.length}</span></h2>
        <p class="suave">No todos los residentes son candidatos: la idoneidad se valora paciente a paciente.</p>
        ${residentes.length ? html`<table class="tabla"><thead><tr><th>Ficha</th><th>Paciente</th><th>Criterios</th><th>Medicamentos</th></tr></thead><tbody>
          ${residentes.map(p => html`<tr><td>${p.ficha}</td><td><a href="#/pacientes/${p.id}"><b>${p.nombre}</b></a></td><td>${p.criterios?.length ? html`<span class="insignia ok">Evaluados</span>` : html`<span class="insignia aviso">Sin evaluar</span>`}</td><td>${(p.meds || []).filter(m => !m.fin || m.fin >= hoy()).length}</td></tr>`)}</tbody></table>` : ''}
        <div class="fila-acc"><a class="btn sec" href="#/pacientes/nuevo">Añadir residente</a></div></section>
      <section class="tarjeta"><h2>Entregas</h2>
        ${pendientes.length ? html`<div class="caja info"><b>${pendientes.length}</b> dispositivos verificados pendientes de entregar.</div><div class="fila-acc"><button class="btn" data-a="entregar">Registrar entrega</button></div>` : html`<p class="suave">No hay dispositivos verificados pendientes de entregar.</p>`}
        ${entregas.length ? html`<table class="tabla"><thead><tr><th>Fecha</th><th>Dispositivos</th><th>Periodo</th><th>Recibe</th><th>Entrega</th><th></th></tr></thead><tbody>
          ${entregas.slice(0, 30).map(e => html`<tr><td>${ff(e.fecha)} ${e.hora}</td><td>${e.spds.length}</td><td>${ff(e.desde)} a ${ff(e.hasta)}</td><td>${e.receptor}</td><td>${e.usuario}</td><td class="acc"><button class="btn mini sec" data-a="albaran" data-id="${e.id}">Imprimir</button></td></tr>`)}</tbody></table>` : ''}</section>
      <section class="tarjeta"><h2>Comunicaciones del centro</h2>
        ${c.comunicaciones?.length ? html`<ul class="historial">${c.comunicaciones.slice(0, 40).map(x => html`<li><time>${ff(x.fecha)}</time><span>${x.paciente ? html`<b>${x.paciente}:</b> ` : ''}${x.texto}${x.escrito ? '' : raw(' <span class="insignia aviso">No consta por escrito</span>')}</span><small>${x.de} → ${x.usuario}</small></li>`)}</ul>` : html`<p class="suave">Sin comunicaciones registradas.</p>`}
        <div class="fila-acc"><button class="btn sec" data-a="comunicacion">Registrar comunicación</button></div></section>`;
  }
  await pinta();
}

function proxima(fecha) { let f = sumarAnios(fecha, 1); while (f < hoy()) f = sumarAnios(f, 1); return f; }
