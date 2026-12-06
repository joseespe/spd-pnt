// Hoja de trabajo (anexo F): preparación, verificación y entrega de cada dispositivo.
import { db, auditar, siguiente } from '../db.js';
import { html, raw, campo, modal, confirmar, acciones, toast, hoy, ff, ffh, ahora, uid, sumarDias, nf, sha256, estable, sinTildes, leerForm } from '../util.js';
import { sesion, pedirFirma, usuariosActivos } from '../auth.js';
import * as P from '../pnt.js';
import { posologia, unidades, lotes, caducidadLinea, finDeMes, medVigente, seIncluye, fraccionada, ambienteHoy, dispositivosVigentes } from '../modelo.js';
import { leerCodigo, capturarSeparador } from '../gs1.js';
import * as I from '../impresion.js';

export async function render(el, [a, b]) {
  if (a === 'nueva') {
    const s = await nueva(b);
    location.replace(s ? `#/spd/${s.id}` : b ? `#/pacientes/${b}` : '#/spd');
    return;
  }
  return a ? hoja(el, a) : lista(el);
}

const cuentan = s => !['anulado', 'noapto'].includes(s.estado);
const insignia = s => html`<span class="insignia ${P.ESTADOS_SPD[s.estado].c}">${P.ESTADOS_SPD[s.estado].t}</span>`;
// Lo que queda fijado al firmar la elaboración. Su huella permite detectar cambios posteriores.
const nucleo = s => ({ num: s.num, pacienteId: s.pacienteId, paciente: s.paciente, desde: s.desde, hasta: s.hasta, caducidad: s.caducidad, lineas: s.lineas, noIncluidos: s.noIncluidos, justificacion: s.justificacion || null, sellado: s.sellado, material: s.material || null, elaborador: s.elaborador });
const huella = s => sha256(estable(nucleo(s)));

// Líneas de la hoja a partir de la medicación de la ficha. Conserva los envases ya leídos.
function construir(p, desde, hasta, previas = []) {
  const lineas = [], noIncluidos = [];
  for (const m of p.meds || []) {
    if (!medVigente(m, desde, hasta)) continue;
    if (!seIncluye(m)) { noIncluidos.push({ nombre: [m.nombre, m.dosis].filter(Boolean).join(' '), posologia: posologia(m) }); continue; }
    const d = m.inicio && m.inicio > desde ? m.inicio : desde, h = m.fin && m.fin < hasta ? m.fin : hasta;
    const antes = previas.find(l => l.medId === m.id && l.cn === m.cn);
    lineas.push({
      id: antes?.id || uid(), medId: m.id, cn: m.cn || '', nombre: m.nombre, forma: m.forma, dosis: m.dosis || '', via: m.via || '',
      D: m.D, A: m.A, C: m.C, N: m.N, dias: m.dias, pauta: m.pauta || '', aspecto: m.aspecto || '', prec: m.prec || [], controlado: !!m.controlado,
      uds: unidades(m, d, h), parcial: d !== desde || h !== hasta ? `Solo del ${ff(d)} al ${ff(h)}` : '',
      envases: antes?.envases || [], incid: antes?.incid || '',
    });
  }
  return { lineas, noIncluidos };
}

// ---------- Nueva hoja ----------
async function nueva(pacienteId) {
  const [pacs, spds, centros] = await Promise.all([db.todos('pacientes'), db.todos('spd'), db.todos('centros')]);
  const activos = pacs.filter(p => p.estado !== 'baja').sort((a, b) => a.nombre.localeCompare(b.nombre));
  if (!activos.length) { toast('Primero da de alta un paciente.', 'aviso'); return null; }
  const inicioSugerido = pid => {
    const u = spds.filter(s => s.pacienteId === pid && cuentan(s)).sort((a, b) => b.hasta.localeCompare(a.hasta))[0];
    return u && u.hasta >= hoy() ? sumarDias(u.hasta, 1) : hoy();
  };
  const pre = activos.find(p => p.id === pacienteId)?.id || activos[0].id;
  const d = await modal({
    titulo: 'Nueva hoja de trabajo', aceptar: 'Crear hoja', ancho: '620px',
    cuerpo: html`${campo('Paciente', 'pacienteId', pre, { tipo: 'select', opciones: activos.map(p => [p.id, `${p.nombre} · ficha ${p.ficha}`]) })}
      <div class="rejilla">${campo('Primer día de uso', 'desde', inicioSugerido(pre), { tipo: 'date', req: true, clase: 'c2' })}
        ${campo('Días que cubre', 'dias', 7, { tipo: 'number', req: true, attrs: 'min="1" max="31" step="1"', clase: 'c2', ayuda: 'Normalmente 7.' })}</div>
      <div id="mas-de-dos" hidden><div class="caja aviso">Este paciente ya tiene ${P.MAX_DISPOSITIVOS} dispositivos en uso o pendientes. El PNT solo permite preparar más con justificación escrita y análisis de riesgo.</div>
        ${campo('Justificación', 'justif', '', { tipo: 'area' })}
        <p class="suave">El análisis de riesgo ha tenido en cuenta:</p>
        <div class="lista-checks">${P.ANALISIS_RIESGO.map((r, i) => html`<label class="check"><input type="checkbox" data-grupo name="riesgo" value="${i}"> <span>${r}</span></label>`)}</div></div>`,
    alAbrir: (dlg, form) => {
      const ver = () => { dlg.querySelector('#mas-de-dos').hidden = dispositivosVigentes(spds, form.pacienteId.value).length < P.MAX_DISPOSITIVOS; };
      form.pacienteId.addEventListener('change', () => { form.desde.value = inicioSugerido(form.pacienteId.value); ver(); });
      ver();
    },
    validar: x => {
      const p = pacs.find(q => q.id === x.pacienteId);
      const hasta = sumarDias(x.desde, x.dias - 1);
      if (!p.criterios?.length) return 'Falta evaluar los criterios de inclusión de este paciente (en su ficha).';
      if (p.tipo === 'centro') { if (!centros.find(c => c.id === p.centroId)?.autorizacionFecha) return 'El centro no tiene anotada la autorización firmada (anexo B2).'; }
      else if (!p.autorizacion?.firmada) return 'El paciente no tiene anotada la autorización firmada (anexo B1). Anótala en su ficha.';
      const choca = spds.find(s => s.pacienteId === p.id && cuentan(s) && s.desde <= hasta && s.hasta >= x.desde);
      if (choca) return `Ya existe el SPD ${choca.num} para esas fechas (${ff(choca.desde)} a ${ff(choca.hasta)}).`;
      if (!construir(p, x.desde, hasta).lineas.length) return 'El paciente no tiene medicamentos que vayan dentro del dispositivo en esas fechas.';
      if (dispositivosVigentes(spds, p.id).length >= P.MAX_DISPOSITIVOS) {
        if (!x.justif) return 'Escribe la justificación para preparar más de dos dispositivos.';
        if (x.riesgo.length < P.ANALISIS_RIESGO.length) return 'Marca todos los puntos del análisis de riesgo una vez considerados.';
      }
      return null;
    },
  });
  if (!d) return null;
  const p = pacs.find(q => q.id === d.pacienteId);
  const hasta = sumarDias(d.desde, d.dias - 1);
  const anio = hoy().slice(0, 4);
  const s = {
    id: uid(), num: `${anio}-${String(await siguiente('spd-' + anio)).padStart(4, '0')}`, pacienteId: p.id, paciente: p.nombre, ficha: p.ficha,
    creado: ahora(), creadoPor: sesion.nombre, elaboracion: '', desde: d.desde, hasta, caducidad: hasta, ...construir(p, d.desde, hasta),
    prep: {}, sellado: '', estado: 'borrador', anot: [],
    justificacion: d.justif ? { texto: d.justif, riesgos: P.ANALISIS_RIESGO, usuario: sesion.nombre, ts: ahora() } : null,
  };
  await db.put('spd', s);
  auditar('Hoja de trabajo creada', s.num, d.justif ? 'Más de dos dispositivos, con justificación' : '');
  if (p.pendienteRevision) toast('La medicación de este paciente cambió y aún no se ha registrado la revisión del tratamiento.', 'aviso');
  return s;
}

// ---------- Listado ----------
async function lista(el) {
  const spds = (await db.todos('spd')).sort((a, b) => b.creado.localeCompare(a.creado));
  let q = '', estado = '';
  el.innerHTML = html`<header class="cab"><h1>Hojas de trabajo</h1><div class="cab-acc"><a class="btn" href="#/spd/nueva">Nueva hoja de trabajo</a></div></header>
    <div class="barra"><input type="search" id="q" placeholder="Buscar por nº de SPD o paciente" aria-label="Buscar">
      <select id="estado" aria-label="Estado"><option value="">Todos los estados</option>${Object.entries(P.ESTADOS_SPD).map(([k, v]) => html`<option value="${k}">${v.t}</option>`)}</select></div>
    <div id="tabla"></div>`;
  const pinta = () => {
    const filas = spds.filter(s => (!estado || s.estado === estado) && (!q || sinTildes(`${s.num} ${s.paciente}`).includes(q)));
    el.querySelector('#tabla').innerHTML = filas.length ? html`<table class="tabla"><thead><tr><th>Nº SPD</th><th>Paciente</th><th>Periodo de uso</th><th>Caducidad</th><th>Estado</th><th>Elaborado</th><th>Verificado</th></tr></thead><tbody>
      ${filas.slice(0, 300).map(s => html`<tr><td><a href="#/spd/${s.id}"><b>${s.num}</b></a></td><td>${s.paciente}</td><td>${ff(s.desde)} a ${ff(s.hasta)}</td><td>${ff(s.caducidad)}</td><td>${insignia(s)}</td><td>${s.elaborador?.nombre}</td><td>${s.verif?.nombre}</td></tr>`)}
      </tbody></table>${filas.length > 300 ? html`<p class="suave">Se muestran las 300 más recientes. Usa el buscador para encontrar las demás.</p>` : ''}` : html`<p class="vacio">${spds.length ? 'Ninguna hoja coincide.' : 'Todavía no hay hojas de trabajo.'}</p>`;
  };
  el.querySelector('#q').oninput = e => { q = sinTildes(e.target.value.trim()); pinta(); };
  el.querySelector('#estado').onchange = e => { estado = e.target.value; pinta(); };
  pinta();
}

// ---------- Hoja ----------
async function hoja(el, id) {
  let s, p, amb, integro = true, materiales = [];
  const guardar = async () => { await db.put('spd', s); await pinta(); };
  const borrador = () => s.estado === 'borrador';

  // Lo que impide firmar la elaboración
  function pendientes() {
    const f = [];
    if (!s.lineas.length) f.push('La hoja no tiene medicamentos.');
    for (const l of s.lineas) {
      const cad = caducidadLinea(l);
      if (!lotes(l).length || !cad) f.push(`${l.nombre}: falta el lote o la caducidad.`);
      else if (cad < s.hasta) f.push(`${l.nombre}: caduca el ${ff(cad)}, antes de que termine el periodo de uso (${ff(s.hasta)}).`);
    }
    if (!s.material) f.push('Indica el lote del dispositivo utilizado.');
    if (!s.sellado) f.push('Indica el tipo de cierre del dispositivo.');
    const sinHacer = P.PASOS_PREPARACION.filter(x => !s.prep[x.id]).length;
    if (sinHacer) f.push(`Quedan ${sinHacer} pasos de la preparación sin confirmar.`);
    if (amb.estado === 'mal') f.push(`La zona de elaboración está fuera de rango: ${amb.mal.join(' y ')}.`);
    return f;
  }

  async function leer(texto) {
    const r = leerCodigo(texto);
    if (!r) return toast('No se reconoce el código leído.', 'error');
    if (r.soloCN) return toast('Ese código no lleva lote ni caducidad. Lee el Datamatrix (el cuadrado) o añade el envase a mano.', 'aviso');
    if (!r.cn) return toast('El código no contiene un código nacional español. Añade el envase a mano.', 'aviso');
    const l = s.lineas.find(x => x.cn === r.cn);
    if (!l) return toast(`C.N. ${r.cn}: este medicamento NO está en la hoja de trabajo de este paciente.`, 'error');
    if (!r.lote || !r.caducidad) return toast('El código no trae lote o caducidad. Añade el envase a mano.', 'aviso');
    if (r.caducidad < hoy()) return toast(`${l.nombre}: envase CADUCADO (${ff(r.caducidad)}). No se puede usar.`, 'error');
    if (r.caducidad < s.hasta) return toast(`${l.nombre}: caduca el ${ff(r.caducidad)}, antes de que termine el periodo de uso. No se puede usar.`, 'error');
    if (r.serie && l.envases.some(e => e.serie === r.serie)) return toast('Ese envase ya estaba leído.', 'aviso');
    if (r.serie) {
      const otro = (await db.todos('spd')).find(o => o.pacienteId !== s.pacienteId && o.lineas.some(x => x.envases.some(e => e.serie === r.serie && e.gtin === r.gtin)));
      if (otro) return toast(`Ese envase consta en el SPD ${otro.num} de otro paciente. Solo pueden usarse envases dispensados a este paciente.`, 'error');
    }
    l.envases.push({ serie: r.serie, lote: r.lote, cad: r.caducidad, gtin: r.gtin });
    await guardar();
    toast(r.dudoso ? `${l.nombre}: lote ${r.lote}, caducidad ${ff(r.caducidad)}. Lectura con dudas: compruébalo con el envase.` : `${l.nombre}: lote ${r.lote}, caducidad ${ff(r.caducidad)}`, r.dudoso ? 'aviso' : 'ok');
  }

  acciones(el, {
    envase: async ({ id: lid }) => {
      const l = s.lineas.find(x => x.id === lid);
      const d = await modal({ titulo: `Envase de ${l.nombre}`, ancho: '480px', aceptar: 'Añadir',
        cuerpo: html`<p class="suave">Copia los datos del envase dispensado a este paciente.</p>
          ${campo('Lote', 'lote', '', { req: true, attrs: 'autocomplete="off"' })}
          ${campo('Caducidad (mes y año)', 'cad', '', { tipo: 'month', req: true })}
          ${campo('Nº de serie (opcional)', 'serie', '', { attrs: 'autocomplete="off"' })}`,
        validar: x => {
          const cad = finDeMes(x.cad);
          if (cad < hoy()) return 'Ese envase está caducado.';
          if (cad < s.hasta) return `Caduca antes de que termine el periodo de uso (${ff(s.hasta)}). No se puede usar.`;
          return null;
        } });
      if (!d) return;
      l.envases.push({ serie: d.serie, lote: d.lote.toUpperCase(), cad: finDeMes(d.cad), gtin: '', manual: true });
      await guardar();
    },
    quitarEnvase: async ({ id: lid, i }) => { s.lineas.find(x => x.id === lid).envases.splice(Number(i), 1); await guardar(); },
    incidLinea: async ({ id: lid }) => {
      const l = s.lineas.find(x => x.id === lid);
      const d = await modal({ titulo: `Incidencias de ${l.nombre}`, ancho: '480px', cuerpo: campo('Incidencias en la preparación', 'incid', l.incid, { tipo: 'area' }) });
      if (!d) return;
      l.incid = d.incid; await guardar();
    },
    sincronizar: async () => {
      p = await db.get('pacientes', s.pacienteId);
      Object.assign(s, construir(p, s.desde, s.hasta, s.lineas));
      s.paciente = p.nombre; s.prep = {};
      await guardar(); toast('Hoja actualizada con la medicación de la ficha.');
    },
    fechas: async () => {
      const dias = Math.round((new Date(s.hasta) - new Date(s.desde)) / 86400000) + 1;
      const d = await modal({ titulo: 'Periodo de uso', ancho: '460px',
        cuerpo: html`${campo('Primer día de uso', 'desde', s.desde, { tipo: 'date', req: true })}${campo('Días que cubre', 'dias', dias, { tipo: 'number', req: true, attrs: 'min="1" max="31" step="1"' })}`,
        validar: async x => {
          const hasta = sumarDias(x.desde, x.dias - 1);
          const choca = (await db.todos('spd')).find(o => o.id !== s.id && o.pacienteId === s.pacienteId && cuentan(o) && o.desde <= hasta && o.hasta >= x.desde);
          return choca ? `Se solapa con el SPD ${choca.num} (${ff(choca.desde)} a ${ff(choca.hasta)}).` : null;
        } });
      if (!d) return;
      s.desde = d.desde; s.hasta = sumarDias(d.desde, d.dias - 1); s.caducidad = s.hasta;
      Object.assign(s, construir(p, s.desde, s.hasta, s.lineas)); s.prep = {};
      await guardar();
    },
    firmarElab: async () => {
      const falta = pendientes();
      if (falta.length) { toast('No se puede firmar: ' + falta[0], 'error'); return; }
      const f = await pedirFirma({ titulo: 'Firmar la elaboración', texto: `Firmas como farmacéutico elaborador del SPD ${s.num} de ${s.paciente}. Después ya no se podrá modificar la hoja.`,
        extra: amb.estado === 'sin' ? html`<div class="caja aviso">Hoy no se ha registrado la temperatura y la humedad de la zona de elaboración.</div>` : '' });
      if (!f) return;
      s.elaborador = { id: f.id, nombre: f.nombre, ts: ahora() };
      s.elaboracion = hoy(); s.estado = 'elaborado'; s.caducidad = s.hasta; s.ambiente = amb.ult ? { temp: amb.ult.temp, hum: amb.ult.hum, hora: amb.ult.hora } : null;
      s.huella = await huella(s);
      await guardar(); auditar('SPD elaborado', s.num, s.huella);
      toast('Elaboración firmada. Falta la verificación.');
    },
    firmarVerif: async () => {
      const d = leerForm(el.querySelector('#form-verif'));
      const items = Object.fromEntries(P.VERIFICACION.map(x => [x.id, d['v_' + x.id]]));
      if (Object.values(items).some(v => !v)) { toast('Marca APTO o NO APTO en los cinco controles.', 'error'); return; }
      const apto = Object.values(items).every(v => v === 'apto');
      if (!apto && !d.obs) { toast('Explica en las observaciones qué no es apto.', 'error'); return; }
      const f = await pedirFirma({ titulo: 'Firmar la verificación', texto: apto ? `Firmas como farmacéutico verificador que el SPD ${s.num} es APTO.` : `Firmas que el SPD ${s.num} NO ES APTO. El dispositivo no se puede entregar y hay que prepararlo de nuevo.` });
      if (!f) return;
      if (f.id === s.elaborador.id && (await usuariosActivos(true)).length > 1
        && !(await confirmar('El mismo farmacéutico', 'Has elaborado tú este dispositivo. El PNT pide que, si es posible, lo verifique otro farmacéutico. ¿Firmas igualmente?', { aceptar: 'Firmar igualmente' }))) return;
      s.verif = { items, obs: d.obs, id: f.id, nombre: f.nombre, ts: ahora(), resultado: apto ? 'apto' : 'noapto' };
      s.estado = apto ? 'verificado' : 'noapto';
      await guardar(); auditar(apto ? 'SPD verificado: apto' : 'SPD verificado: NO APTO', s.num, d.obs);
      toast(apto ? 'Verificado. Ya se puede entregar.' : 'Marcado como no apto.', apto ? 'ok' : 'aviso');
    },
    entregar: async () => {
      const previos = (await db.todos('spd')).filter(o => o.pacienteId === s.pacienteId && o.estado === 'entregado');
      const primera = !previos.length;
      const d = await modal({ titulo: `Entrega del SPD ${s.num}`, ancho: '720px', aceptar: 'Continuar y firmar',
        cuerpo: html`<div class="rejilla">${campo('Fecha de entrega', 'fecha', hoy(), { tipo: 'date', req: true, clase: 'c2' })}
          ${campo('Quién lo recoge', 'recoge', p?.responsable || s.paciente, { req: true, clase: 'c2' })}</div>
          ${primera ? html`<div class="caja info">Primera entrega: enseña un dispositivo de muestra con placebos y comprueba que sabe extraer la medicación. Entrégale la hoja de su tratamiento (anexo I).</div>
            <table class="tabla compacta"><thead><tr><th>Anexo J · verificaciones</th><th>Sí</th><th>No</th><th>Observaciones</th></tr></thead><tbody>
            ${P.PRIMERA_ENTREGA.map(x => html`<tr><td>${x.grupo ? html`<small class="suave">${x.grupo}</small><br>` : ''}${x.t}</td>
              <td><input type="radio" name="j_${x.id}" value="si" required aria-label="Sí"></td><td><input type="radio" name="j_${x.id}" value="no" aria-label="No"></td><td><input name="jo_${x.id}" aria-label="Observaciones"></td></tr>`)}</tbody></table>
            ${campo('Fecha previsible de la 2ª entrega', 'segunda', sumarDias(s.hasta, 0), { tipo: 'date' })}`
            : campo('Dispositivo de la semana anterior', 'anterior', '', { tipo: 'select', req: true, opciones: [['', '—'], ['bien', 'Lo muestra y lo ha usado correctamente'], ['errores', 'Lo muestra y hay errores de uso o de conservación'], ['notrae', 'No lo trae']] })}
          ${campo('¿Ha habido cambios en su medicación?', 'cambios', '', { tipo: 'select', req: true, opciones: [['', '—'], ['no', 'No, ninguno'], ['si', 'Sí']] })}
          ${campo('Qué ha cambiado, y otras observaciones', 'obs', '', { tipo: 'area', filas: 2 })}
          ${campo('Se entregan los prospectos de los medicamentos acondicionados', 'prospectos', true, { tipo: 'check' })}
          ${campo('Medicación sobrante', 'sobrante', p?.autorizacion?.deposito === 'no' ? 'paciente' : 'farmacia', { tipo: 'select', opciones: [['farmacia', 'Queda en custodia en la farmacia'], ['paciente', 'Se la lleva el paciente'], ['nada', 'No sobra medicación']] })}
          ${campo('Se le recuerda guardarlo en lugar fresco, seco, sin luz y fuera del alcance de los niños', 'conservacion', true, { tipo: 'check' })}`,
        validar: x => (x.cambios === 'si' || x.anterior === 'errores') && !x.obs ? 'Describe en las observaciones los cambios o los errores detectados.' : null,
      });
      if (!d) return;
      const f = await pedirFirma({ titulo: 'Firmar la entrega', texto: `Entregas el SPD ${s.num} a ${d.recoge}.` });
      if (!f) return;
      s.entrega = { fecha: d.fecha, recoge: d.recoge, anterior: d.anterior || 'primera', cambios: d.cambios, obs: d.obs, prospectos: d.prospectos, sobrante: d.sobrante, id: f.id, nombre: f.nombre, ts: ahora() };
      if (primera) s.entrega.primera = { segunda: d.segunda, items: Object.fromEntries(P.PRIMERA_ENTREGA.map(x => [x.id, d['j_' + x.id]])), obs: Object.fromEntries(P.PRIMERA_ENTREGA.map(x => [x.id, d['jo_' + x.id]])) };
      s.estado = 'entregado';
      await db.put('spd', s);
      // Seguimiento en la ficha del paciente
      p = await db.get('pacientes', s.pacienteId);
      if (p) {
        (p.cambios ||= []).unshift({ ts: ahora(), usuario: f.nombre, texto: `Entregado el SPD ${s.num}${d.cambios === 'si' ? `. Comunica cambios en la medicación: ${d.obs}` : ''}` });
        if (d.cambios === 'si') p.pendienteRevision = true;
        if (d.anterior === 'errores') (p.incidencias ||= []).unshift({ id: uid(), fecha: d.fecha, tipo: 'Uso incorrecto del dispositivo', medId: '', med: '', texto: d.obs, resolucion: '', medico: false, cerrada: false, usuario: f.nombre });
        await db.put('pacientes', p);
      }
      auditar('SPD entregado', s.num);
      await pinta();
      toast(d.cambios === 'si' ? 'Entregado. Actualiza la medicación en la ficha del paciente y revisa el tratamiento.' : 'Entrega registrada.', d.cambios === 'si' ? 'aviso' : 'ok');
    },
    anotar: async () => {
      const f = await pedirFirma({ titulo: 'Añadir anotación', texto: 'La hoja firmada no se modifica: la anotación queda añadida con tu nombre y la fecha.', soloFarmaceuticos: false,
        extra: campo('Anotación', 'texto', '', { tipo: 'area', req: true }) });
      if (!f) return;
      (s.anot ||= []).push({ ts: ahora(), usuario: f.nombre, texto: f.datos.texto });
      await guardar(); auditar('Anotación en SPD', s.num);
    },
    anular: async () => {
      const f = await pedirFirma({ titulo: `Anular el SPD ${s.num}`, texto: 'El registro se conserva marcado como anulado. El dispositivo no debe usarse; si ya está entregado, hay que retirarlo.',
        extra: campo('Motivo', 'motivo', '', { tipo: 'area', req: true }) });
      if (!f) return;
      s.anulado = { ts: ahora(), usuario: f.nombre, motivo: f.datos.motivo, estadoPrevio: s.estado };
      s.estado = 'anulado';
      await guardar(); auditar('SPD anulado', s.num, f.datos.motivo);
    },
    impF: async () => I.previa(`Anexo F · Hoja de trabajo ${s.num}`, I.hojaF(s, await I.datosFarmacia())),
    impG: async () => I.previa(`Etiqueta del anverso · ${s.num}`, I.etiquetas(s, await I.datosFarmacia(), 'anverso')),
    impH: async () => I.previa(`Etiqueta del reverso · ${s.num}`, I.etiquetas(s, await I.datosFarmacia(), 'reverso')),
    impJ: async () => I.previa(`Anexo J · Primera entrega ${s.num}`, I.hojaJ(s, await I.datosFarmacia())),
    impI: async () => I.previa('Anexo I · Tratamiento para el paciente', I.hojaI(p, await I.datosFarmacia(), { nombre: sesion.nombre })),
  });

  // Pasos de la preparación y tipo de cierre: se guardan al marcarlos
  el.addEventListener('change', async e => {
    if (!s || !borrador()) return;
    if (e.target.dataset.paso) { s.prep[e.target.dataset.paso] = e.target.checked; await db.put('spd', s); actualizarPie(); }
    if (e.target.name === 'sellado') { s.sellado = e.target.value; await db.put('spd', s); actualizarPie(); }
    if (e.target.id === 'material') {
      const m = materiales.find(x => x.id === e.target.value);
      s.material = m ? { id: m.id, nombre: m.nombre, fabricante: m.fabricante || '', lote: m.lote } : null;
      await db.put('spd', s); actualizarPie();
    }
  });
  el.addEventListener('keydown', e => {
    if (e.target.id !== 'lector' || e.key !== 'Enter') return;
    e.preventDefault();
    const v = e.target.value; e.target.value = '';
    if (v.trim()) leer(v);
  });
  function actualizarPie() {
    const z = el.querySelector('#pendientes'); if (!z) return;
    const f = pendientes();
    z.innerHTML = f.length ? html`<div class="caja aviso"><b>Antes de firmar:</b><ul>${f.map(x => html`<li>${x}</li>`)}</ul></div>` : html`<div class="caja ok">Todo listo para firmar la elaboración.</div>`;
  }

  async function pinta() {
    s = await db.get('spd', id);
    if (!s) { el.innerHTML = html`<p class="vacio">Esta hoja no existe. <a href="#/spd">Volver</a></p>`; return; }
    [p, amb, materiales] = await Promise.all([db.get('pacientes', s.pacienteId), ambienteHoy(), db.todos('material')]);
    materiales = materiales.filter(m => !m.agotado || m.id === s.material?.id);
    integro = !s.huella || s.huella === await huella(s);
    const b = borrador();
    const cruzada = s.lineas.some(l => l.prec.includes('cruzada'));
    const hayFoco = document.activeElement?.id === 'lector';
    let grupoV = '';
    el.innerHTML = html`
      <p class="miga"><a href="#/spd">Hojas de trabajo</a> ›</p>
      <header class="cab"><div><p class="sobre">Hoja de trabajo · anexo F</p><h1>SPD ${s.num} ${insignia(s)}</h1>
        <p><a href="#/pacientes/${s.pacienteId}"><b>${s.paciente}</b></a> · ficha ${s.ficha}</p></div>
        <div class="cab-acc"><button class="btn sec" data-a="impF">Hoja de trabajo</button><button class="btn sec" data-a="impG">Etiqueta anverso</button><button class="btn sec" data-a="impH">Etiqueta reverso</button></div></header>
      ${!integro ? html`<div class="caja error"><b>Atención:</b> el contenido de esta hoja no coincide con la huella guardada al firmarla. El registro puede haber sido alterado.</div>` : ''}
      ${s.anulado ? html`<div class="caja error"><b>Anulado</b> el ${ffh(s.anulado.ts)} por ${s.anulado.usuario}: ${s.anulado.motivo}</div>` : ''}
      ${p?.alergias ? html`<div class="caja error"><b>Alergias e intolerancias del paciente:</b> ${p.alergias}</div>` : ''}
      ${b && amb.estado === 'mal' ? html`<div class="caja error">Zona de elaboración fuera de rango: ${amb.mal.join(' y ')}. <a href="#/instalaciones">Registrar la corrección</a></div>` : ''}
      ${b && amb.estado === 'sin' ? html`<div class="caja aviso">Hoy no se ha registrado la temperatura y la humedad de la zona de elaboración. <a href="#/instalaciones">Registrar ahora</a></div>` : ''}
      ${b && cruzada ? html`<div class="caja aviso">Contiene medicamentos con riesgo de contaminación cruzada: prepáralo en último lugar, con guantes nuevos, y limpia la zona antes y después. <a href="#/instalaciones/limpieza">Registrar la limpieza</a></div>` : ''}
      ${b && p?.pendienteRevision ? html`<div class="caja aviso">La medicación del paciente cambió y no se ha registrado la revisión del tratamiento. <a href="#/pacientes/${s.pacienteId}">Ir a la ficha</a></div>` : ''}
      ${s.justificacion ? html`<div class="caja info"><b>Más de ${P.MAX_DISPOSITIVOS} dispositivos, con análisis de riesgo</b> (${s.justificacion.usuario}): ${s.justificacion.texto}</div>` : ''}

      <dl class="datos resumen">
        <div><dt>Periodo de uso</dt><dd>${ff(s.desde)} a ${ff(s.hasta)} ${b ? html`<button class="btn mini sec" data-a="fechas">Cambiar</button>` : ''}</dd></div>
        <div><dt>Caducidad del SPD</dt><dd><b>${ff(s.caducidad)}</b></dd></div>
        <div><dt>Elaboración</dt><dd>${s.elaborador ? html`${s.elaborador.nombre}<br><small>${ffh(s.elaborador.ts)}</small>` : 'Sin firmar'}</dd></div>
        <div><dt>Verificación</dt><dd>${s.verif ? html`${s.verif.nombre}<br><small>${ffh(s.verif.ts)}</small>` : 'Sin firmar'}</dd></div>
        <div><dt>Entrega</dt><dd>${s.entrega ? html`${ff(s.entrega.fecha)} a ${s.entrega.recoge}<br><small>${s.entrega.nombre}</small>` : '—'}</dd></div>
        ${s.material && !b ? html`<div><dt>Dispositivo</dt><dd>${s.material.nombre}<br><small>Lote ${s.material.lote} · ${s.sellado === 'termo' ? 'termosellado' : 'sellado en frío'}</small></dd></div>` : ''}
      </dl>

      <section class="tarjeta"><h2>Medicamentos del dispositivo</h2>
        ${b ? html`<div class="lector"><label for="lector">Lector de códigos</label><input id="lector" autocomplete="off" placeholder="Pasa aquí el Datamatrix de cada envase: se rellenan lote, caducidad y nº de serie">
          <button class="btn sec" data-a="sincronizar" title="Vuelve a cargar la medicación desde la ficha del paciente">Actualizar desde la ficha</button></div>` : ''}
        <table class="tabla hoja-trabajo"><thead><tr><th>C.N.</th><th>Medicamento</th><th class="n">D</th><th class="n">A</th><th class="n">C</th><th class="n">N</th><th class="n">Uds.</th><th>Vía</th><th>Lote · caducidad</th><th>Incidencias</th></tr></thead><tbody>
        ${s.lineas.map(l => html`<tr class="${b && !l.envases.length ? 'falta' : ''}"><td>${l.cn || html`<span class="suave">—</span>`}</td>
          <td><b>${l.nombre}</b> ${l.dosis}${l.aspecto ? html`<br><small class="suave">${l.aspecto}</small>` : ''}
            ${l.prec.length || fraccionada(l) || l.controlado || l.parcial || !l.dias.every(Boolean) ? html`<br>${P.PRECAUCIONES.filter(x => l.prec.includes(x.id)).map(x => html`<span class="insignia aviso">${x.corto}</span> `)}${fraccionada(l) ? html`<span class="insignia aviso">Partido</span> ` : ''}${l.controlado ? html`<span class="insignia aviso">Controlado</span> ` : ''}${!l.dias.every(Boolean) ? html`<span class="insignia info">Solo ${P.DIAS.filter((d, i) => l.dias[i]).join(', ')}</span> ` : ''}${l.parcial ? html`<span class="insignia info">${l.parcial}</span>` : ''}` : ''}</td>
          <td class="n">${nf(l.D || 0)}</td><td class="n">${nf(l.A || 0)}</td><td class="n">${nf(l.C || 0)}</td><td class="n">${nf(l.N || 0)}</td><td class="n"><b>${nf(l.uds)}</b></td><td>${l.via}</td>
          <td>${l.envases.map((e, i) => html`<div class="envase"><b>${e.lote}</b> · ${ff(e.cad)}${e.serie ? html` <small class="suave" title="Nº de serie">${e.serie}</small>` : ''}${e.manual ? html` <small class="suave">(a mano)</small>` : ''}${b ? html` <button class="quitar" data-a="quitarEnvase" data-id="${l.id}" data-i="${i}" aria-label="Quitar envase">×</button>` : ''}</div>`)}
            ${b ? html`<button class="btn mini sec" data-a="envase" data-id="${l.id}">${l.envases.length ? 'Otro envase' : 'Añadir a mano'}</button>` : ''}</td>
          <td>${l.incid}${b ? html` <button class="btn mini sec" data-a="incidLinea" data-id="${l.id}">${l.incid ? 'Editar' : 'Anotar'}</button>` : ''}</td></tr>`)}
        </tbody></table>
        ${s.noIncluidos.length ? html`<p><b>No incluidos en el dispositivo</b> (van en la etiqueta del anverso): ${s.noIncluidos.map(n => `${n.nombre} (${n.posologia || 'sin pauta'})`).join('; ')}</p>` : ''}
      </section>

      ${b ? html`<section class="tarjeta"><h2>Preparación</h2>
        <div class="lista-checks pasos">${P.PASOS_PREPARACION.map(x => html`<label class="check"><input type="checkbox" data-paso="${x.id}"${s.prep[x.id] ? raw(' checked') : ''}> <span>${x.t}</span></label>`)}</div>
        <label class="campo"><span>Dispositivo utilizado</span><select id="material"><option value="">—</option>${materiales.map(m => html`<option value="${m.id}"${m.id === s.material?.id ? raw(' selected') : ''}>${m.nombre} · lote ${m.lote}${m.certificado ? '' : ' (sin certificado de conformidad)'}</option>`)}</select>
          <small>${materiales.length ? 'Lote del material de envasado, para su trazabilidad.' : html`No hay dispositivos dados de alta. <a href="#/instalaciones/material">Añadir el lote de dispositivos</a>`}</small></label>
        <div class="opciones"><span>Cierre del dispositivo:</span>
          <label><input type="radio" name="sellado" value="frio"${s.sellado === 'frio' ? raw(' checked') : ''}> Sellado en frío (por presión)</label>
          <label><input type="radio" name="sellado" value="termo"${s.sellado === 'termo' ? raw(' checked') : ''}> Termosellado</label></div>
        <div id="pendientes"></div>
        <div class="fila-acc"><button class="btn" data-a="firmarElab">Firmar la elaboración</button><button class="btn sec peligro-sec" data-a="anular">Anular la hoja</button></div>
      </section>` : ''}

      ${s.estado === 'elaborado' ? html`<section class="tarjeta"><h2>Verificación</h2>
        <p class="suave">Comprobación final, si es posible por un farmacéutico distinto del que ha elaborado el dispositivo. Verifica con la etiqueta delante.</p>
        <form id="form-verif"><table class="tabla compacta"><thead><tr><th>Control</th><th class="n">Apto</th><th class="n">No apto</th></tr></thead><tbody>
          ${P.VERIFICACION.map(x => { const c = x.grupo !== grupoV ? html`<tr class="sub"><td colspan="3">${x.grupo}</td></tr>` : ''; grupoV = x.grupo;
            return html`${c}<tr><td>${x.t}</td><td class="n"><input type="radio" name="v_${x.id}" value="apto" aria-label="Apto"></td><td class="n"><input type="radio" name="v_${x.id}" value="noapto" aria-label="No apto"></td></tr>`; })}
        </tbody></table>${campo('Observaciones', 'obs', '', { tipo: 'area', filas: 2 })}</form>
        <div class="fila-acc"><button class="btn" data-a="firmarVerif">Firmar la verificación</button><button class="btn sec peligro-sec" data-a="anular">Anular la hoja</button></div>
      </section>` : ''}

      ${s.verif ? html`<section class="tarjeta"><h2>Verificación ${s.verif.resultado === 'apto' ? html`<span class="insignia ok">Apto</span>` : html`<span class="insignia error">No apto</span>`}</h2>
        <ul class="hechos">${P.VERIFICACION.map(x => html`<li class="${s.verif.items[x.id] === 'apto' ? 'bien' : 'mal'}">${x.t} <b>${s.verif.items[x.id] === 'apto' ? 'Apto' : 'No apto'}</b></li>`)}</ul>
        ${s.verif.obs ? html`<p><b>Observaciones:</b> ${s.verif.obs}</p>` : ''}
        ${s.estado === 'noapto' ? html`<div class="caja error">Este dispositivo no se puede entregar. Prepara uno nuevo. <a href="#/spd/nueva/${s.pacienteId}">Nueva hoja de trabajo</a></div>` : ''}
      </section>` : ''}

      ${s.estado === 'verificado' ? html`<section class="tarjeta"><h2>Entrega</h2>
        ${p?.tipo === 'centro' ? html`<p>Paciente institucionalizado: lo habitual es entregar todos los dispositivos del centro juntos, desde <a href="#/centros/${p.centroId}">la ficha del centro</a>.</p>` : html`<p class="suave">Pide el dispositivo de la semana anterior y pregunta por cambios en la medicación.</p>`}
        <div class="fila-acc"><button class="btn" data-a="entregar">Registrar la entrega</button><button class="btn sec peligro-sec" data-a="anular">Anular</button></div></section>` : ''}

      ${s.entrega ? html`<section class="tarjeta"><h2>Entrega</h2><dl class="datos">
        <div><dt>Fecha</dt><dd>${ff(s.entrega.fecha)}</dd></div><div><dt>Recoge</dt><dd>${s.entrega.recoge}</dd></div><div><dt>Entrega</dt><dd>${s.entrega.nombre}</dd></div>
        <div><dt>Dispositivo anterior</dt><dd>${{ primera: 'Primera entrega', bien: 'Usado correctamente', errores: 'Con errores', notrae: 'No lo trae', centro: 'Entrega al centro' }[s.entrega.anterior]}</dd></div>
        <div><dt>Cambios de medicación</dt><dd>${s.entrega.cambios === 'si' ? 'Sí' : 'No'}</dd></div><div><dt>Prospectos</dt><dd>${s.entrega.prospectos ? 'Entregados' : 'No entregados'}</dd></div></dl>
        ${s.entrega.obs ? html`<p><b>Observaciones:</b> ${s.entrega.obs}</p>` : ''}
        <div class="fila-acc">${s.entrega.primera ? html`<button class="btn sec" data-a="impJ">Imprimir anexo J</button>` : ''}${p ? html`<button class="btn sec" data-a="impI">Hoja para el paciente (anexo I)</button>` : ''}
          ${s.estado === 'entregado' ? html`<button class="btn sec peligro-sec" data-a="anular">Anular y retirar</button>` : ''}</div></section>` : ''}

      ${!b ? html`<section class="tarjeta"><h2>Anotaciones</h2>
        ${s.anot?.length ? html`<ul class="historial">${s.anot.map(a => html`<li><time>${ffh(a.ts)}</time><span>${a.texto}</span><small>${a.usuario}</small></li>`)}</ul>` : html`<p class="suave">La hoja firmada no se puede modificar. Si hay que corregir o añadir algo, se hace con una anotación firmada.</p>`}
        <div class="fila-acc"><button class="btn sec" data-a="anotar">Añadir anotación</button></div>
        ${s.huella ? html`<p class="huella">${integro ? 'Registro íntegro' : 'Registro alterado'} · huella ${s.huella.slice(0, 16)}…</p>` : ''}</section>` : ''}`;
    if (b) {
      const lec = el.querySelector('#lector');
      capturarSeparador(lec);
      if (hayFoco || !el.dataset.pintado) lec.focus();
      actualizarPie();
    }
    el.dataset.pintado = '1';
  }
  await pinta();
}
