// Trazabilidad: qué pacientes y dispositivos llevan un lote, un medicamento o un envase concreto.
import { db, auditar } from '../db.js';
import { html, ff, toast, descargar, sinTildes, hoy } from '../util.js';
import { ESTADOS_SPD } from '../pnt.js';
import { leerCodigo, capturarSeparador } from '../gs1.js';
import * as I from '../impresion.js';

export async function render(el) {
  const [spds, pacs] = await Promise.all([db.todos('spd'), db.todos('pacientes')]);
  const tel = Object.fromEntries(pacs.map(p => [p.id, [p.telefono, p.telefono2].filter(Boolean).join(' · ')]));
  let filas = [], consulta = '';

  el.innerHTML = html`<header class="cab"><div><h1>Trazabilidad</h1>
    <p class="suave">Para una alerta o retirada: localiza a quién se le ha entregado un lote y en qué dispositivos.</p></div></header>
    <form class="barra" id="buscar"><input type="search" id="q" required minlength="3" autocomplete="off" placeholder="Lote, código nacional, nº de serie o nombre. También puedes leer el Datamatrix del envase.">
      <button class="btn">Buscar</button></form>
    <div id="res"><p class="vacio">Escribe al menos 3 caracteres.</p></div>`;
  const q = el.querySelector('#q');
  capturarSeparador(q);
  q.focus();

  function buscar() {
    let t = q.value.trim();
    const cod = leerCodigo(t);
    let por = null;
    if (cod?.lote) { por = { lote: cod.lote, cn: cod.cn }; t = `lote ${cod.lote}${cod.cn ? ` · C.N. ${cod.cn}` : ''}`; q.value = cod.lote; }
    const n = sinTildes(t);
    filas = [];
    for (const s of spds) for (const l of s.lineas) for (const e of (l.envases.length ? l.envases : [{}])) {
      const ok = por ? (e.lote === por.lote && (!por.cn || l.cn === por.cn))
        : (sinTildes(e.lote) === n || sinTildes(e.lote).includes(n) || l.cn === t || e.serie === t || sinTildes(l.nombre).includes(n));
      if (ok) filas.push({ id: s.id, num: s.num, pacienteId: s.pacienteId, paciente: s.paciente, telefono: tel[s.pacienteId] || '', cn: l.cn, nombre: l.nombre, lote: e.lote || '', serie: e.serie || '', cad: e.cad || '', desde: s.desde, hasta: s.hasta, estado: s.estado, entrega: s.entrega?.fecha || '' });
    }
    filas.sort((a, b) => b.desde.localeCompare(a.desde));
    consulta = t;
    auditar('Consulta de trazabilidad', consulta, `${filas.length} resultados`);
    const afectados = new Set(filas.filter(f => f.estado !== 'anulado').map(f => f.pacienteId)).size;
    const nDisp = new Set(filas.map(f => f.id)).size;
    el.querySelector('#res').innerHTML = filas.length ? html`
      <div class="caja info"><b>${afectados}</b> ${afectados === 1 ? 'paciente' : 'pacientes'} y <b>${nDisp}</b> ${nDisp === 1 ? 'dispositivo' : 'dispositivos'}. Los que están en uso hoy aparecen marcados.</div>
      <div class="fila-acc"><button class="btn sec" id="imp">Imprimir informe</button><button class="btn sec" id="csv">Exportar a hoja de cálculo</button></div>
      <table class="tabla"><thead><tr><th>Nº SPD</th><th>Paciente</th><th>Teléfono</th><th>Medicamento</th><th>Lote</th><th>Caducidad</th><th>Nº serie</th><th>Periodo de uso</th><th>Estado</th></tr></thead><tbody>
      ${filas.map(f => html`<tr class="${f.estado !== 'anulado' && f.desde <= hoy() && f.hasta >= hoy() ? 'enuso' : ''}"><td><a href="#/spd/${f.id}"><b>${f.num}</b></a></td><td><a href="#/pacientes/${f.pacienteId}">${f.paciente}</a></td><td>${f.telefono}</td>
        <td>${f.nombre}<br><small class="suave">C.N. ${f.cn}</small></td><td><b>${f.lote}</b></td><td>${ff(f.cad)}</td><td><small>${f.serie}</small></td><td>${ff(f.desde)} a ${ff(f.hasta)}${f.desde <= hoy() && f.hasta >= hoy() && f.estado !== 'anulado' ? html` <span class="insignia error">En uso</span>` : ''}</td>
        <td><span class="insignia ${ESTADOS_SPD[f.estado].c}">${ESTADOS_SPD[f.estado].t}</span></td></tr>`)}</tbody></table>`
      : html`<p class="vacio">Ningún dispositivo contiene «${consulta}».</p>`;
    el.querySelector('#imp')?.addEventListener('click', async () => I.previa('Informe de trazabilidad', I.informeTraza(consulta, filas, await I.datosFarmacia())));
    el.querySelector('#csv')?.addEventListener('click', () => {
      const celda = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = [['N SPD', 'Paciente', 'Telefono', 'CN', 'Medicamento', 'Lote', 'Caducidad', 'N serie', 'Desde', 'Hasta', 'Estado', 'Entregado'],
        ...filas.map(f => [f.num, f.paciente, f.telefono, f.cn, f.nombre, f.lote, ff(f.cad), f.serie, ff(f.desde), ff(f.hasta), ESTADOS_SPD[f.estado].t, ff(f.entrega)])]
        .map(r => r.map(celda).join(';')).join('\r\n');
      descargar(`trazabilidad-${hoy()}.csv`, '﻿' + csv, 'text/csv;charset=utf-8');
      toast('Archivo descargado. Contiene datos de pacientes: guárdalo en lugar seguro.', 'aviso');
    });
  }
  el.querySelector('#buscar').addEventListener('submit', e => { e.preventDefault(); buscar(); });
}
