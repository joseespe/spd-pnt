// Base de datos local (IndexedDB). Los datos no salen de este equipo.
import { sha256 } from './util.js';

const NOMBRE = 'spd-pnt';
const VERSION = 1;
// almacén -> campo clave
export const ALMACENES = {
  config: 'id', usuarios: 'id', pacientes: 'id', centros: 'id', spd: 'id',
  ambiente: 'id', limpieza: 'id', entregas: 'id', material: 'id', catalogo: 'cn', auditoria: 'n',
};

let conexion;
export function abrir() {
  return conexion ||= new Promise((ok, ko) => {
    const r = indexedDB.open(NOMBRE, VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const [n, k] of Object.entries(ALMACENES)) {
        if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: k, autoIncrement: n === 'auditoria' });
      }
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}

function tx(almacen, modo, fn) {
  return abrir().then(d => new Promise((ok, ko) => {
    const t = d.transaction(almacen, modo);
    const r = fn(t.objectStore(almacen));
    t.oncomplete = () => ok(r ? r.result : undefined);
    t.onerror = t.onabort = () => ko(t.error);
  }));
}

export const db = {
  get: (a, id) => tx(a, 'readonly', s => s.get(id)),
  todos: a => tx(a, 'readonly', s => s.getAll()),
  put: (a, o) => tx(a, 'readwrite', s => s.put(o)),
  vaciar: a => tx(a, 'readwrite', s => s.clear()),
};

// Numeración correlativa (fichas, SPD por año...).
export async function siguiente(clave) {
  const c = (await db.get('config', 'contadores')) || { id: 'contadores' };
  c[clave] = (c[clave] || 0) + 1;
  await db.put('config', c);
  return c[clave];
}

// ---------- Registro de actividad encadenado ----------
// Cada apunte guarda la huella del anterior: si alguien altera o borra uno, la cadena deja de cuadrar.
let actor = 'sistema';
export const setActor = n => { actor = n; };
let cola = Promise.resolve();

function ultimoApunte() {
  return abrir().then(d => new Promise((ok, ko) => {
    const r = d.transaction('auditoria').objectStore('auditoria').openCursor(null, 'prev');
    r.onsuccess = () => ok(r.result ? r.result.value : null);
    r.onerror = () => ko(r.error);
  }));
}
const huellaApunte = e => sha256(e.prev + JSON.stringify([e.ts, e.usuario, e.accion, e.ref, e.detalle]));

export function auditar(accion, ref = '', detalle = '') {
  const usuario = actor;
  cola = cola.then(async () => {
    const ult = await ultimoApunte();
    const e = { ts: new Date().toISOString(), usuario, accion, ref, detalle, prev: ult ? ult.hash : '0' };
    e.hash = await huellaApunte(e);
    await tx('auditoria', 'readwrite', s => s.add(e));
  }).catch(err => console.error('No se pudo anotar en el registro de actividad', err));
  return cola;
}

export async function comprobarAuditoria() {
  const todos = await db.todos('auditoria');
  let prev = '0';
  for (const e of todos) {
    if (e.prev !== prev || e.hash !== await huellaApunte(e)) return { ok: false, total: todos.length, fallo: e.n };
    prev = e.hash;
  }
  return { ok: true, total: todos.length };
}

// ---------- Copia de seguridad ----------
export async function exportarTodo() {
  const o = { app: 'spd-pnt', version: VERSION, fecha: new Date().toISOString(), datos: {} };
  for (const a of Object.keys(ALMACENES)) o.datos[a] = await db.todos(a);
  return o;
}
export async function importarTodo(o) {
  if (!o || o.app !== 'spd-pnt' || !o.datos) throw new Error('El archivo no es una copia de seguridad de esta aplicación.');
  const d = await abrir();
  const nombres = Object.keys(ALMACENES);
  await new Promise((ok, ko) => {
    const t = d.transaction(nombres, 'readwrite');
    for (const a of nombres) {
      const s = t.objectStore(a);
      s.clear();
      for (const fila of o.datos[a] || []) s.put(fila);
    }
    t.oncomplete = ok;
    t.onerror = t.onabort = () => ko(t.error);
  });
}
