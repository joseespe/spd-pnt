// Utilidades comunes: plantillas HTML seguras, fechas, cifrado y diálogos.

// ---------- Plantillas ----------
// html`...` escapa todo lo que se interpola, salvo lo que ya venga de otro html`` o de raw().
export class Raw {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}
export const raw = s => new Raw(String(s ?? ''));
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function valor(v) {
  if (v == null || v === false) return '';
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(valor).join('');
  return esc(v);
}
export function html(partes, ...vals) {
  let o = '';
  partes.forEach((p, i) => { o += p; if (i < vals.length) o += valor(vals[i]); });
  return new Raw(o);
}

// ---------- Fechas (siempre en hora local, guardadas como AAAA-MM-DD) ----------
export const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hoy = () => iso(new Date());
export const ahora = () => new Date().toISOString();
export function aFecha(s) { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); }
export function sumarDias(s, n) { const d = aFecha(s); d.setDate(d.getDate() + n); return iso(d); }
export function sumarAnios(s, n) { const d = aFecha(s); d.setFullYear(d.getFullYear() + n); return iso(d); }
export const diasEntre = (a, b) => Math.round((aFecha(b) - aFecha(a)) / 86400000);
export function ff(s) { if (!s) return ''; const [y, m, d] = s.slice(0, 10).split('-'); return `${d}/${m}/${y}`; }
export function ffh(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const horaActual = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function fechaLarga(s) { const d = aFecha(s || hoy()); return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`; }
export function nombreMes(aaaamm) { const [y, m] = aaaamm.split('-').map(Number); return `${MESES[m - 1]} de ${y}`; }

// Números con coma decimal; vacío si no hay valor.
export function nf(x) { return x == null || x === '' ? '' : String(Math.round(Number(x) * 100) / 100).replace('.', ','); }
export const uid = () => crypto.randomUUID();

// ---------- Cifrado ----------
const cod = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const deHex = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
export async function sha256(t) { return hex(await crypto.subtle.digest('SHA-256', cod.encode(t))); }
export const sal = () => hex(crypto.getRandomValues(new Uint8Array(16)));
export async function derivar(secreto, salHex, vueltas = 150000) {
  const k = await crypto.subtle.importKey('raw', cod.encode(secreto), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: deHex(salHex), iterations: vueltas, hash: 'SHA-256' }, k, 256));
}
async function claveAES(clave, salHex) {
  const k = await crypto.subtle.importKey('raw', cod.encode(clave), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: deHex(salHex), iterations: 250000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
function aBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function deBase64(b) { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
export async function cifrar(texto, clave) {
  const s = sal(); const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await claveAES(clave, s), cod.encode(texto));
  return { cifrado: 1, sal: s, iv: hex(iv), datos: aBase64(new Uint8Array(c)) };
}
export async function descifrar(o, clave) {
  const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deHex(o.iv) }, await claveAES(clave, o.sal), deBase64(o.datos));
  return new TextDecoder().decode(p);
}
// JSON con las claves ordenadas, para que la huella de un registro sea siempre la misma.
export function estable(o) {
  if (Array.isArray(o)) return '[' + o.map(estable).join(',') + ']';
  if (o && typeof o === 'object') return '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + estable(o[k])).join(',') + '}';
  return JSON.stringify(o ?? null);
}

// ---------- Interfaz ----------
export function toast(msg, tipo = 'ok') {
  let c = document.getElementById('avisos');
  if (!c) { c = document.createElement('div'); c.id = 'avisos'; c.setAttribute('role', 'status'); document.body.append(c); }
  const t = document.createElement('div');
  t.className = 'toast ' + tipo; t.textContent = msg; c.append(t);
  setTimeout(() => t.remove(), tipo === 'error' ? 7000 : 3500);
}

// Clics delegados: <button data-a="nombre" data-id="..."> llama a mapa.nombre(dataset, boton).
export function acciones(el, mapa) {
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-a]');
    if (!b || !el.contains(b)) return;
    const f = mapa[b.dataset.a];
    if (f) { e.preventDefault(); Promise.resolve(f(b.dataset, b, e)).catch(err => { console.error(err); toast('Ha fallado la operación: ' + err.message, 'error'); }); }
  });
}

export function leerForm(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') {
      if (el.dataset.grupo !== undefined) { o[el.name] ||= []; if (el.checked) o[el.name].push(el.value); }
      else o[el.name] = el.checked;
    } else if (el.type === 'radio') {
      if (el.checked) o[el.name] = el.value; else if (!(el.name in o)) o[el.name] = '';
    } else if (el.type === 'number') o[el.name] = el.value === '' ? null : Number(el.value);
    else o[el.name] = el.value.trim();
  }
  return o;
}

export function campo(etq, name, v = '', o = {}) {
  const t = o.tipo || 'text';
  const extra = raw(`${o.req ? ' required' : ''}${o.attrs ? ' ' + o.attrs : ''}`);
  if (t === 'check') return html`<label class="check ${o.clase || ''}"><input type="checkbox" name="${name}"${v ? raw(' checked') : ''}${extra}> <span>${etq}</span></label>`;
  let ctl;
  if (t === 'area') ctl = html`<textarea name="${name}" rows="${o.filas || 3}"${extra}>${v}</textarea>`;
  else if (t === 'select') ctl = html`<select name="${name}"${extra}>${o.opciones.map(op => {
    const [val, txt] = Array.isArray(op) ? op : [op, op];
    return html`<option value="${val}"${String(val) === String(v ?? '') ? raw(' selected') : ''}>${txt}</option>`;
  })}</select>`;
  else ctl = html`<input type="${t}" name="${name}" value="${v ?? ''}"${extra}>`;
  return html`<label class="campo ${o.clase || ''}"><span>${etq}${o.req ? raw(' <b class="req" title="Obligatorio">*</b>') : ''}</span>${ctl}${o.ayuda ? html`<small>${o.ayuda}</small>` : ''}</label>`;
}

// Diálogo con formulario. Devuelve los datos del formulario o null si se cancela.
export function modal({ titulo, cuerpo, aceptar = 'Guardar', cancelar = 'Cancelar', ancho, alAbrir, validar, peligro }) {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'modal';
    if (ancho) d.style.width = ancho;
    d.innerHTML = html`<form method="dialog">
      <header><h2>${titulo}</h2><button type="button" class="cerrar" aria-label="Cerrar">×</button></header>
      <div class="modal-cuerpo">${cuerpo}</div>
      <p class="error-form" role="alert" hidden></p>
      <footer>${cancelar ? html`<button type="button" class="btn sec cancelar">${cancelar}</button>` : ''}
        <button type="submit" class="btn ${peligro ? 'peligro' : ''}">${aceptar}</button></footer>
    </form>`;
    document.body.append(d);
    const form = d.querySelector('form');
    const fin = v => { d.close(); d.remove(); resolve(v); };
    d.querySelector('.cerrar').onclick = () => fin(null);
    d.querySelector('.cancelar')?.addEventListener('click', () => fin(null));
    d.addEventListener('cancel', e => { e.preventDefault(); fin(null); });
    let ocupado = false;
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (ocupado) return;
      ocupado = true;
      try {
        const datos = leerForm(form);
        const err = validar ? await validar(datos, form) : null;
        if (err) { const p = d.querySelector('.error-form'); p.textContent = err; p.hidden = false; return; }
        fin(datos);
      } finally { ocupado = false; }
    });
    d.showModal();
    alAbrir?.(d, form);
  });
}

export function confirmar(titulo, texto, { aceptar = 'Aceptar', peligro = false } = {}) {
  return modal({ titulo, cuerpo: html`<p>${texto}</p>`, aceptar, peligro, ancho: '460px' }).then(r => r !== null);
}

export function descargar(nombre, contenido, tipo = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  a.download = nombre; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export const sinTildes = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
