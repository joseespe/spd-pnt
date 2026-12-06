// Cálculos del dominio: posología, unidades, lotes, caducidades y condiciones ambientales.
import { DIAS, AMBIENTE } from './pnt.js';
import { aFecha, sumarDias, nf, hoy } from './util.js';
import { db } from './db.js';

const TOMAS = ['D', 'A', 'C', 'N'];
export const sumaTomas = l => TOMAS.reduce((s, k) => s + (Number(l[k]) || 0), 0);
export const fraccionada = l => TOMAS.some(k => !Number.isInteger(Number(l[k]) || 0));
export const todosLosDias = l => !l.dias || l.dias.every(Boolean);

// Días del periodo [desde, hasta] en los que toca tomar el medicamento.
export function diasDelPeriodo(l, desde, hasta) {
  let n = 0;
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) {
    const dia = (aFecha(f).getDay() + 6) % 7; // lunes = 0
    if (!l.dias || l.dias[dia]) n++;
  }
  return n;
}
export const unidades = (l, desde, hasta) => Math.round(sumaTomas(l) * diasDelPeriodo(l, desde, hasta) * 100) / 100;

export function posologia(l) {
  if (l.demanda) return l.pauta ? `A demanda: ${l.pauta}` : 'A demanda';
  if (!sumaTomas(l)) return l.pauta || '';
  let t = TOMAS.map(k => nf(l[k] || 0)).join(' - ');
  if (!todosLosDias(l)) t += ` (${DIAS.filter((d, i) => l.dias[i]).join(', ')})`;
  if (l.pauta) t += ` · ${l.pauta}`;
  return t;
}

export const lotes = l => [...new Set((l.envases || []).map(e => e.lote).filter(Boolean))];
export function caducidadLinea(l) {
  const c = (l.envases || []).map(e => e.cad).filter(Boolean).sort();
  return c[0] || '';
}
// Caducidad tecleada como mes y año: vale hasta el último día de ese mes.
export function finDeMes(aaaamm) {
  const [a, m] = aaaamm.split('-').map(Number);
  return `${aaaamm}-${String(new Date(a, m, 0).getDate()).padStart(2, '0')}`;
}

export const medVigente = (m, desde, hasta) => (!m.inicio || m.inicio <= hasta) && (!m.fin || m.fin >= desde);
export const seIncluye = m => m.acond !== 'no' && !m.demanda;

export function fueraDeRango(r) {
  const p = [];
  if (r.temp < AMBIENTE.tMin || r.temp > AMBIENTE.tMax) p.push(`temperatura ${nf(r.temp)} ºC (debe estar entre ${AMBIENTE.tMin} y ${AMBIENTE.tMax} ºC)`);
  if (r.hum < AMBIENTE.hMin || r.hum > AMBIENTE.hMax) p.push(`humedad ${nf(r.hum)} % (debe estar entre ${AMBIENTE.hMin} y ${AMBIENTE.hMax} %)`);
  return p;
}
// Estado de la zona de elaboración hoy: 'sin' (sin registro), 'mal' o 'bien'.
export async function ambienteHoy() {
  const regs = (await db.todos('ambiente')).filter(r => r.fecha === hoy()).sort((a, b) => a.hora.localeCompare(b.hora));
  if (!regs.length) return { estado: 'sin' };
  const ult = regs[regs.length - 1];
  const mal = fueraDeRango(ult);
  return { estado: mal.length ? 'mal' : 'bien', ult, mal };
}

// Dispositivos de un paciente que aún no han terminado su periodo de uso.
export function dispositivosVigentes(spds, pacienteId, excluirId) {
  return spds.filter(s => s.pacienteId === pacienteId && s.id !== excluirId && !['anulado', 'noapto'].includes(s.estado) && s.hasta >= hoy());
}

// Nombre de un medicamento por su código nacional: primero lo ya usado en esta farmacia y, si hay
// conexión y está permitido en Ajustes, la base de datos pública CIMA de la AEMPS (solo se envía el CN).
export async function buscarCN(cn) {
  if (!/^\d{6}$/.test(cn)) return null;
  const local = await db.get('catalogo', cn);
  if (local) return { ...local, origen: 'local' };
  const cfg = await db.get('config', 'farmacia');
  if (cfg?.cima === false || !navigator.onLine) return null;
  try {
    const r = await fetch(`https://cima.aemps.es/cima/rest/medicamento?cn=${cn}`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return null;
    const j = await r.json();
    if (!j?.nombre) return null;
    return { cn, nombre: j.nombre, formaCima: j.formaFarmaceutica?.nombre || '', dosis: j.dosis || '', origen: 'CIMA' };
  } catch { return null; }
}
// Traduce la forma farmacéutica de CIMA a la lista del anexo K.
export function formaDesdeCima(txt) {
  const t = String(txt || '').toUpperCase();
  const tiene = (...p) => p.some(x => t.includes(x));
  const retard = tiene('PROLONGADA', 'MODIFICADA', 'RETARDADA');
  if (tiene('COMPRIMIDO')) {
    if (tiene('BUCODISPERSABLE', 'LIOFILIZADO')) return 'Comprimido de disolución oral';
    if (tiene('DISPERSABLE')) return 'Comprimido dispersable';
    if (tiene('EFERVESCENTE')) return 'Comprimido efervescente';
    if (tiene('MASTICABLE')) return 'Comprimido masticable';
    if (tiene('SUBLINGUAL')) return 'Comprimido sublingual';
    return retard ? 'Comprimido de liberación gradual' : 'Comprimido';
  }
  if (tiene('CÁPSULA', 'CAPSULA')) return retard ? 'Cápsula de liberación retardada' : 'Cápsula';
  if (tiene('GRAGEA')) return retard ? 'Gragea retardada' : 'Gragea';
  if (tiene('GRANULADO')) return 'Granulado';
  if (tiene('POLVO')) return 'Polvo o sobre';
  if (tiene('GOTAS')) return 'Gotas';
  if (tiene('JARABE', 'SOLUCIÓN ORAL', 'SUSPENSIÓN ORAL')) return 'Jarabe';
  if (tiene('POMADA', 'CREMA', 'GEL')) return 'Pomada o crema';
  if (tiene('INHALA', 'AEROSOL', 'PULVERIZACIÓN')) return 'Aerosol o inhalador';
  if (tiene('ÓVULO', 'SUPOSITORIO')) return 'Óvulo o supositorio';
  if (tiene('PARCHE')) return 'Parche transcutáneo';
  if (tiene('INYECTABLE')) return 'Inyectable';
  return t ? 'Otra' : '';
}

export async function recordarMedicamento(m) {
  if (!/^\d{6}$/.test(m.cn || '') || !m.nombre) return;
  await db.put('catalogo', { cn: m.cn, nombre: m.nombre, forma: m.forma || '', dosis: m.dosis || '', aspecto: m.aspecto || '', via: m.via || '' });
}
