// Instalaciones: temperatura y humedad (anexo Ñ), limpieza (anexo P) y material de envasado.
import { db, auditar } from '../db.js';
import { html, raw, campo, modal, acciones, toast, hoy, ff, ahora, uid, nf, horaActual, nombreMes } from '../util.js';
import { sesion } from '../auth.js';
import { AMBIENTE, LIMPIEZA } from '../pnt.js';
import { fueraDeRango } from '../modelo.js';
import * as I from '../impresion.js';

const PESTANAS = [['ambiente', 'Temperatura y humedad'], ['limpieza', 'Limpieza'], ['material', 'Dispositivos y material']];

export async function render(el, [pestana = 'ambiente']) {
  let mes = hoy().slice(0, 7);
  const cab = () => html`<header class="cab"><div><h1>Instalaciones</h1><p class="suave">Zona de elaboración: condiciones, limpieza y material de envasado.</p></div></header>
    <nav class="pestanas">${PESTANAS.map(([k, t]) => html`<a href="#/instalaciones/${k}" class="${k === pestana ? 'activa' : ''}">${t}</a>`)}</nav>`;
  const selMes = () => html`<label class="campo en-linea"><span>Mes</span><input type="month" id="mes" value="${mes}"></label>`;
  el.addEventListener('change', e => { if (e.target.id === 'mes' && e.target.value) { mes = e.target.value; pinta(); } });

  acciones(el, {
    medir: async () => {
      const d = await modal({ titulo: 'Registrar temperatura y humedad', ancho: '520px', aceptar: 'Registrar',
        cuerpo: html`<div class="rejilla">${campo('Fecha', 'fecha', hoy(), { tipo: 'date', req: true, clase: 'c2' })}${campo('Hora', 'hora', horaActual(), { tipo: 'time', req: true, clase: 'c2' })}
          ${campo(`Temperatura (ºC)`, 'temp', null, { tipo: 'number', req: true, clase: 'c2', attrs: 'step="0.1" min="-10" max="50"', ayuda: `Entre ${AMBIENTE.tMin} y ${AMBIENTE.tMax} ºC` })}
          ${campo('Humedad relativa (%)', 'hum', null, { tipo: 'number', req: true, clase: 'c2', attrs: 'step="1" min="0" max="100"', ayuda: `Entre ${AMBIENTE.hMin} y ${AMBIENTE.hMax} %` })}</div>
          ${campo('Observaciones / acción correctora', 'obs', '', { tipo: 'area', filas: 2, ayuda: 'Obligatoria si algún valor está fuera de rango.' })}`,
        alAbrir: d => d.querySelector('[name=temp]').focus(),
        validar: x => fueraDeRango(x).length && !x.obs ? `Fuera de rango: ${fueraDeRango(x).join(' y ')}. Indica la acción correctora.` : null });
      if (!d) return;
      await db.put('ambiente', { id: uid(), ...d, usuario: sesion.nombre, ts: ahora() });
      const mal = fueraDeRango(d);
      auditar('Registro de temperatura y humedad', `${nf(d.temp)} ºC · ${nf(d.hum)} %`, mal.length ? 'Fuera de rango' : '');
      toast(mal.length ? 'Registrado. Valores fuera de rango: no prepares SPD hasta corregirlo y volver a medir.' : 'Registrado.', mal.length ? 'aviso' : 'ok');
      mes = d.fecha.slice(0, 7); await pinta();
    },
    impN: async () => I.previa('Anexo Ñ · Temperatura y humedad', I.ambienteN(mes, await delMes('ambiente'), await I.datosFarmacia())),
    limpiar: async ({ tipo }) => {
      const plan = LIMPIEZA[tipo];
      const d = await modal({ titulo: `Limpieza ${plan.nombre.toLowerCase()}`, ancho: '560px', aceptar: 'Registrar',
        cuerpo: html`<div class="rejilla">${campo('Fecha', 'fecha', hoy(), { tipo: 'date', req: true, clase: 'c2' })}${campo('Hora', 'hora', horaActual(), { tipo: 'time', req: true, clase: 'c2' })}</div>
          <div class="lista-checks">${plan.tareas.map((t, i) => html`<label class="check"><input type="checkbox" data-grupo name="tareas" value="${i}" checked> <span>${t}</span></label>`)}</div>
          ${campo('Productos utilizados y observaciones', 'obs', '', { tipo: 'area', filas: 2 })}`,
        validar: x => x.tareas.length ? null : 'Marca al menos una tarea realizada.' });
      if (!d) return;
      await db.put('limpieza', { id: uid(), tipo, fecha: d.fecha, hora: d.hora, tareas: d.tareas.map(i => plan.tareas[i]), obs: d.obs, usuario: sesion.nombre, ts: ahora() });
      auditar('Registro de limpieza', plan.nombre);
      toast('Limpieza registrada.'); mes = d.fecha.slice(0, 7); await pinta();
    },
    impP: async () => I.previa('Anexo P · Registro de limpieza', I.limpiezaP(mes, await delMes('limpieza'), await I.datosFarmacia())),
    material: async ({ id }) => {
      const act = id ? await db.get('material', id) : null;
      const v = act || { recepcion: hoy(), certificado: true };
      const d = await modal({ titulo: act ? 'Material de envasado' : 'Nuevo lote de dispositivos', ancho: '620px',
        cuerpo: html`<p class="suave">Los dispositivos deben estar homologados y tener certificado de conformidad del fabricante para contener medicamentos. No se reutilizan.</p>
          <div class="rejilla">${campo('Dispositivo', 'nombre', v.nombre, { req: true, clase: 'c2', attrs: 'placeholder="Blíster semanal 28 alvéolos"' })}
            ${campo('Fabricante', 'fabricante', v.fabricante, { clase: 'c2' })}
            ${campo('Lote', 'lote', v.lote, { req: true })}${campo('Caducidad', 'caducidad', v.caducidad, { tipo: 'date' })}
            ${campo('Recepción', 'recepcion', v.recepcion, { tipo: 'date' })}${campo('Unidades', 'unidades', v.unidades, { tipo: 'number', attrs: 'min="0"' })}</div>
          ${campo('Tengo el certificado de conformidad del fabricante', 'certificado', v.certificado, { tipo: 'check' })}
          ${campo('Agotado o retirado (no ofrecerlo en las hojas de trabajo)', 'agotado', v.agotado, { tipo: 'check' })}
          ${campo('Observaciones', 'obs', v.obs, { tipo: 'area', filas: 2 })}` });
      if (!d) return;
      await db.put('material', { id: act?.id || uid(), alta: act?.alta || ahora(), ...d });
      auditar(act ? 'Material modificado' : 'Alta de material de envasado', `${d.nombre} · lote ${d.lote}`);
      await pinta();
    },
  });

  const delMes = async almacen => (await db.todos(almacen)).filter(r => r.fecha.slice(0, 7) === mes).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));

  async function pinta() {
    if (pestana === 'limpieza') {
      const todos = await db.todos('limpieza'), regs = await delMes('limpieza'), h = hoy();
      const hecho = { diaria: todos.some(l => l.tipo === 'diaria' && l.fecha === h), mensual: todos.some(l => l.tipo === 'mensual' && l.fecha.slice(0, 7) === h.slice(0, 7)), anual: todos.some(l => l.tipo === 'anual' && l.fecha.slice(0, 4) === h.slice(0, 4)) };
      const cuando = { diaria: 'hoy', mensual: 'este mes', anual: 'este año' };
      el.innerHTML = html`${cab()}
        <div class="planes">${['diaria', 'mensual', 'anual', 'extra'].map(t => html`<section class="tarjeta"><h2>${LIMPIEZA[t].nombre}
          ${t === 'extra' ? '' : hecho[t] ? html`<span class="insignia ok">Hecha ${cuando[t]}</span>` : html`<span class="insignia aviso">Pendiente ${cuando[t]}</span>`}</h2>
          <ul class="hechos">${LIMPIEZA[t].tareas.map(x => html`<li>${x}</li>`)}</ul>
          <div class="fila-acc"><button class="btn ${hecho[t] ? 'sec' : ''}" data-a="limpiar" data-tipo="${t}">Registrar</button></div></section>`)}</div>
        <section class="tarjeta"><div class="cab-seccion"><h2>Registro de ${nombreMes(mes)}</h2>${selMes()}<button class="btn sec" data-a="impP">Imprimir</button></div>
          ${regs.length ? html`<table class="tabla"><thead><tr><th>Fecha</th><th>Tipo</th><th>Tareas</th><th>Responsable</th><th>Observaciones</th></tr></thead><tbody>
            ${regs.map(r => html`<tr><td>${ff(r.fecha)} ${r.hora}</td><td>${LIMPIEZA[r.tipo].nombre}</td><td>${r.tareas.join('; ')}</td><td>${r.usuario}</td><td>${r.obs}</td></tr>`)}</tbody></table>` : html`<p class="vacio">Sin registros este mes.</p>`}</section>`;
    } else if (pestana === 'material') {
      const mat = (await db.todos('material')).sort((a, b) => (a.agotado ? 1 : 0) - (b.agotado ? 1 : 0) || b.alta.localeCompare(a.alta));
      el.innerHTML = html`${cab()}<section class="tarjeta"><div class="cab-seccion"><h2>Dispositivos de dosificación</h2><button class="btn" data-a="material">Nuevo lote</button></div>
        <p class="suave">Registro del material de envasado. En cada hoja de trabajo se anota qué lote de dispositivo se ha usado.</p>
        ${mat.length ? html`<table class="tabla"><thead><tr><th>Dispositivo</th><th>Fabricante</th><th>Lote</th><th>Caducidad</th><th>Recepción</th><th>Certificado</th><th></th></tr></thead><tbody>
          ${mat.map(m => html`<tr class="${m.agotado ? 'apagada' : ''}"><td><b>${m.nombre}</b>${m.agotado ? html` <span class="insignia neutro">Agotado</span>` : ''}</td><td>${m.fabricante}</td><td>${m.lote}</td><td>${ff(m.caducidad)}</td><td>${ff(m.recepcion)}</td>
            <td>${m.certificado ? html`<span class="insignia ok">Sí</span>` : html`<span class="insignia error">Falta</span>`}</td><td class="acc"><button class="btn mini sec" data-a="material" data-id="${m.id}">Editar</button></td></tr>`)}</tbody></table>` : html`<p class="vacio">Da de alta el lote de dispositivos que estás usando.</p>`}</section>`;
    } else {
      const regs = await delMes('ambiente');
      el.innerHTML = html`${cab()}
        <section class="tarjeta"><div class="cab-seccion"><h2>Registro de ${nombreMes(mes)}</h2>${selMes()}<button class="btn" data-a="medir">Registrar medición</button><button class="btn sec" data-a="impN">Imprimir</button></div>
          <p class="suave">Zona de elaboración: temperatura entre ${AMBIENTE.tMin} y ${AMBIENTE.tMax} ºC y humedad relativa entre ${AMBIENTE.hMin} y ${AMBIENTE.hMax} %. Los registros no se modifican: si hay un error, se añade otro con la observación.</p>
          ${regs.length ? html`<table class="tabla"><thead><tr><th>Fecha</th><th>Hora</th><th class="n">Temperatura</th><th class="n">Humedad</th><th>Responsable</th><th>Observaciones / acción correctora</th></tr></thead><tbody>
            ${regs.map(r => { const mal = fueraDeRango(r).length; return html`<tr class="${mal ? 'mal' : ''}"><td>${ff(r.fecha)}</td><td>${r.hora}</td><td class="n">${nf(r.temp)} ºC</td><td class="n">${nf(r.hum)} %</td><td>${r.usuario}</td><td>${mal ? raw('<span class="insignia error">Fuera de rango</span> ') : ''}${r.obs}</td></tr>`; })}</tbody></table>` : html`<p class="vacio">Sin mediciones este mes.</p>`}</section>`;
    }
  }
  await pinta();
}
