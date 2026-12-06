// Pantalla de inicio: lo que hay que hacer hoy según el PNT.
import { db } from '../db.js';
import { html, hoy, ff, sumarDias, sumarAnios, diasEntre } from '../util.js';
import { ambienteHoy, dispositivosVigentes } from '../modelo.js';
import { PLAZOS, ESTADOS_SPD } from '../pnt.js';

export async function render(el) {
  const [cfg, usuarios, pacientes, spds, centros, limpieza, amb] = await Promise.all([
    db.get('config', 'farmacia'), db.todos('usuarios'), db.todos('pacientes'), db.todos('spd'), db.todos('centros'), db.todos('limpieza'), ambienteHoy(),
  ]);
  const h = hoy();
  const avisos = []; // { c: 'error'|'aviso'|'info', t, enlace, accion }
  const pon = (c, t, enlace, accion) => avisos.push({ c, t, enlace, accion });

  // Zona de elaboración
  if (amb.estado === 'sin') pon('aviso', 'Hoy no se ha registrado la temperatura y la humedad de la zona de elaboración.', '#/instalaciones', 'Registrar');
  if (amb.estado === 'mal') pon('error', `Zona de elaboración fuera de rango: ${amb.mal.join(' y ')}. No prepares SPD hasta corregirlo.`, '#/instalaciones', 'Ver');
  if (!limpieza.some(l => l.tipo === 'diaria' && l.fecha === h)) pon('aviso', 'Falta el registro de la limpieza diaria de hoy.', '#/instalaciones/limpieza', 'Registrar');
  if (!limpieza.some(l => l.tipo === 'mensual' && l.fecha.slice(0, 7) === h.slice(0, 7))) pon('info', 'La limpieza mensual (baldas y estanterías) no está registrada este mes.', '#/instalaciones/limpieza', 'Registrar');
  if (!limpieza.some(l => l.tipo === 'anual' && l.fecha.slice(0, 4) === h.slice(0, 4))) pon('info', 'La limpieza anual (armarios, paredes) no está registrada este año.', '#/instalaciones/limpieza', 'Registrar');

  // Farmacia
  const vence = (fecha, anios) => fecha ? diasEntre(h, sumarAnios(fecha, anios)) : null;
  const dDecl = vence(cfg?.declaracionFecha, PLAZOS.declaracionAnios);
  if (dDecl === null) pon('aviso', 'No consta la fecha de la declaración responsable (anexo M). Debe presentarse antes de iniciar la actividad.', '#/ajustes', 'Anotar');
  else if (dDecl < 0) pon('error', `La declaración responsable tiene más de ${PLAZOS.declaracionAnios} años. Presenta una nueva.`, '#/ajustes', 'Ver');
  else if (dDecl <= 90) pon('aviso', `La declaración responsable cumple ${PLAZOS.declaracionAnios} años el ${ff(sumarAnios(cfg.declaracionFecha, PLAZOS.declaracionAnios))}.`, '#/ajustes', 'Ver');
  if (!cfg?.seguroPoliza) pon('info', 'No consta el seguro de responsabilidad civil que cubre la actividad de SPD.', '#/ajustes', 'Anotar');
  else if (cfg.seguroVence && diasEntre(h, cfg.seguroVence) <= 30) pon(diasEntre(h, cfg.seguroVence) < 0 ? 'error' : 'aviso', `El seguro de responsabilidad civil vence el ${ff(cfg.seguroVence)}.`, '#/ajustes', 'Ver');
  for (const u of usuarios.filter(x => x.activo)) {
    const d = vence(u.formacion, PLAZOS.formacionAnios);
    if (d === null) pon('info', `No consta la fecha de formación en SPD de ${u.nombre}.`, '#/ajustes', 'Anotar');
    else if (d <= 90) pon(d < 0 ? 'error' : 'aviso', `La formación en SPD de ${u.nombre} ${d < 0 ? 'tiene más de' : 'cumple'} ${PLAZOS.formacionAnios} años${d < 0 ? '' : ` el ${ff(sumarAnios(u.formacion, PLAZOS.formacionAnios))}`}.`, '#/ajustes', 'Ver');
  }
  if (!cfg?.ultimaCopia || diasEntre(cfg.ultimaCopia, h) > 7) pon('aviso', cfg?.ultimaCopia ? `La última copia de seguridad es del ${ff(cfg.ultimaCopia)}.` : 'Todavía no has hecho ninguna copia de seguridad.', '#/ajustes', 'Hacer copia');

  // Centros
  for (const c of centros.filter(x => !x.baja)) {
    if (!c.convenioFecha) { pon('aviso', `${c.nombre}: no consta el convenio firmado (anexo L).`, `#/centros/${c.id}`, 'Ver'); continue; }
    let fin = sumarAnios(c.convenioFecha, 1);
    while (fin < h) fin = sumarAnios(fin, 1); // se prorroga por años
    const d = diasEntre(h, fin);
    if (d <= PLAZOS.convenioAvisoDias + 15 && d >= PLAZOS.convenioAvisoDias - 15) pon('info', `${c.nombre}: el convenio se prorroga el ${ff(fin)}. Si alguna parte no quiere renovar, debe avisar 2 meses antes.`, `#/centros/${c.id}`, 'Ver');
  }

  // Pacientes
  const activos = pacientes.filter(p => p.estado !== 'baja');
  for (const p of activos) {
    if (p.tipo !== 'centro' && !p.autorizacion?.firmada) pon('aviso', `${p.nombre}: falta la autorización firmada (anexo B1).`, `#/pacientes/${p.id}`, 'Ver');
    for (const m of p.meds || []) if (m.fin && m.fin >= h && diasEntre(h, m.fin) <= 7) pon('info', `${p.nombre}: ${m.nombre} termina el ${ff(m.fin)}.`, `#/pacientes/${p.id}`, 'Ver');
  }

  // Trabajo pendiente
  const porEstado = e => spds.filter(s => s.estado === e);
  const tocaPreparar = activos.map(p => {
    const suyos = spds.filter(s => s.pacienteId === p.id && !['anulado', 'noapto'].includes(s.estado));
    const ultimo = suyos.sort((a, b) => b.hasta.localeCompare(a.hasta))[0];
    return { p, ultimo, dias: ultimo ? diasEntre(h, ultimo.hasta) : null, vigentes: dispositivosVigentes(spds, p.id).length };
  }).filter(x => (x.p.meds || []).length && (x.dias === null || x.dias <= 3)).sort((a, b) => (a.dias ?? -999) - (b.dias ?? -999));

  const orden = { error: 0, aviso: 1, info: 2 };
  avisos.sort((a, b) => orden[a.c] - orden[b.c]);
  const cola = (titulo, lista, vacio) => html`<section class="tarjeta"><h2>${titulo} <span class="cuenta">${lista.length}</span></h2>
    ${lista.length ? html`<ul class="lista-enlaces">${lista.slice(0, 8).map(s => html`<li><a href="#/spd/${s.id}"><b>${s.num}</b> ${s.paciente}<span>${ff(s.desde)} a ${ff(s.hasta)}</span></a></li>`)}</ul>${lista.length > 8 ? html`<p class="suave">y ${lista.length - 8} más en <a href="#/spd">Hojas de trabajo</a></p>` : ''}` : html`<p class="suave">${vacio}</p>`}</section>`;

  el.innerHTML = html`
    <header class="cab"><div><p class="sobre">${cfg?.nombre || ''}</p><h1>Hoy, ${ff(h)}</h1></div>
      <div class="cab-acc"><a class="btn" href="#/spd/nueva">Nueva hoja de trabajo</a><a class="btn sec" href="#/pacientes/nuevo">Nuevo paciente</a></div></header>
    <div class="cifras">
      <a href="#/pacientes"><b>${activos.length}</b><span>pacientes en el servicio</span></a>
      <a href="#/spd"><b>${porEstado('borrador').length}</b><span>${ESTADOS_SPD.borrador.t.toLowerCase()}</span></a>
      <a href="#/spd"><b>${porEstado('elaborado').length}</b><span>pendientes de verificar</span></a>
      <a href="#/spd"><b>${porEstado('verificado').length}</b><span>pendientes de entregar</span></a>
    </div>
    <div class="dos-col">
      <section class="tarjeta"><h2>Avisos <span class="cuenta">${avisos.length}</span></h2>
        ${avisos.length ? html`<ul class="avisos-lista">${avisos.map(a => html`<li class="${a.c}"><span>${a.t}</span><a href="${a.enlace}">${a.accion}</a></li>`)}</ul>` : html`<p class="suave">Todo al día.</p>`}
      </section>
      <div class="pila">
        <section class="tarjeta"><h2>Toca preparar <span class="cuenta">${tocaPreparar.length}</span></h2>
          ${tocaPreparar.length ? html`<ul class="lista-enlaces">${tocaPreparar.slice(0, 10).map(x => html`<li><a href="#/spd/nueva/${x.p.id}"><b>${x.p.nombre}</b><span>${x.dias === null ? 'Sin ningún SPD todavía' : x.dias < 0 ? `Su último SPD terminó el ${ff(x.ultimo.hasta)}` : x.dias === 0 ? 'Su SPD termina hoy' : `Su SPD termina el ${ff(x.ultimo.hasta)}`}</span></a></li>`)}</ul>` : html`<p class="suave">Ningún paciente necesita un SPD nuevo en los próximos 3 días.</p>`}
        </section>
        ${cola('Pendientes de verificar', porEstado('elaborado'), 'Nada pendiente.')}
        ${cola('Verificados sin entregar', porEstado('verificado'), 'Nada pendiente.')}
      </div>
    </div>`;
}
