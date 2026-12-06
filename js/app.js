// Arranque, acceso con PIN, menú y navegación.
import { abrir, db, auditar } from './db.js';
import { html, raw, leerForm, campo, hoy, uid, toast } from './util.js';
import { sesion, iniciar, cerrarSesion, validarPin, crearPin, usuariosActivos, PIN_ATTRS } from './auth.js';
import { EDICION_PNT } from './pnt.js';
import * as inicio from './vistas/inicio.js';
import * as pacientes from './vistas/pacientes.js';
import * as spd from './vistas/spd.js';
import * as trazabilidad from './vistas/trazabilidad.js';
import * as centros from './vistas/centros.js';
import * as instalaciones from './vistas/instalaciones.js';
import * as ajustes from './vistas/ajustes.js';

const VISTAS = { inicio, pacientes, spd, trazabilidad, centros, instalaciones, ajustes };
const MENU = [
  ['inicio', 'Inicio'], ['pacientes', 'Pacientes'], ['spd', 'Hojas de trabajo'], ['trazabilidad', 'Trazabilidad'],
  ['centros', 'Centros sociosanitarios'], ['instalaciones', 'Instalaciones'], ['ajustes', 'Ajustes'],
];
const MINUTOS_BLOQUEO = 15;
const raiz = document.getElementById('app');
let ultimaActividad = Date.now();

async function arrancar() {
  try { await abrir(); } catch (e) {
    raiz.innerHTML = html`<div class="acceso"><div class="tarjeta"><h1>No se puede abrir la base de datos</h1><p>El navegador no permite guardar datos en este equipo (¿ventana privada?). ${e?.message}</p></div></div>`;
    return;
  }
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(e => console.warn('Sin funcionamiento sin conexión:', e));
  const us = await db.todos('usuarios');
  if (!us.length) asistente(); else acceso();
}

// Primera vez: datos de la farmacia y del farmacéutico titular.
function asistente() {
  raiz.innerHTML = html`<div class="acceso"><form class="tarjeta ancho">
    <p class="sobre">${EDICION_PNT}</p>
    <h1>Puesta en marcha</h1>
    <p class="suave">Estos datos aparecen en las etiquetas y en los documentos. Podrás cambiarlos después en Ajustes.</p>
    <h3>La farmacia</h3>
    <div class="rejilla">
      ${campo('Nombre de la farmacia', 'nombre', '', { req: true, clase: 'c2' })}
      ${campo('Nº de farmacia', 'numero')}
      ${campo('Teléfono', 'telefono', '', { tipo: 'tel' })}
      ${campo('Dirección', 'direccion', '', { clase: 'c2' })}
      ${campo('Población', 'poblacion')}
      ${campo('Provincia', 'provincia')}
    </div>
    <h3>Farmacéutico titular</h3>
    <div class="rejilla">
      ${campo('Nombre y apellidos', 'titular', '', { req: true, clase: 'c2' })}
      ${campo('Nº de colegiado', 'colegiado')}
      <span></span>
      ${campo('PIN personal (4 a 8 cifras)', 'pin', '', { tipo: 'password', req: true, attrs: PIN_ATTRS })}
      ${campo('Repite el PIN', 'pin2', '', { tipo: 'password', req: true, attrs: PIN_ATTRS })}
    </div>
    <p class="suave">El PIN es tu firma: con él abres la aplicación y firmas las hojas de trabajo. No se puede recuperar; si se olvida, otro farmacéutico puede ponerte uno nuevo.</p>
    <p class="error-form" role="alert" hidden></p>
    <button class="btn" type="submit">Empezar</button>
  </form></div>`;
  const form = raiz.querySelector('form');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const d = leerForm(form);
    const err = form.querySelector('.error-form');
    if (d.pin !== d.pin2) { err.textContent = 'Los dos PIN no coinciden.'; err.hidden = false; return; }
    const u = { id: uid(), nombre: d.titular, colegiado: d.colegiado, tipo: 'farmaceutico', funcion: 'Titular. Elaborador y verificador', titular: true, activo: true, alta: hoy(), ...(await crearPin(d.pin)) };
    await db.put('usuarios', u);
    await db.put('config', { id: 'farmacia', nombre: d.nombre, numero: d.numero, telefono: d.telefono, direccion: d.direccion, poblacion: d.poblacion, provincia: d.provincia, cima: true });
    iniciar(u);
    await auditar('Puesta en marcha', d.nombre);
    montar();
  });
}

async function acceso() {
  cerrarSesion();
  document.querySelectorAll('dialog').forEach(d => d.remove());
  const us = await usuariosActivos();
  const cfg = await db.get('config', 'farmacia');
  const ultimo = localStorage.getItem('spd-ultimo-usuario');
  raiz.innerHTML = html`<div class="acceso"><form class="tarjeta">
    <p class="sobre">${cfg?.nombre || 'SPD'}</p>
    <h1>Sistemas personalizados de dosificación</h1>
    <label class="campo"><span>Quién eres</span><select name="usuario">${us.map(u => html`<option value="${u.id}"${u.id === ultimo ? raw(' selected') : ''}>${u.nombre}</option>`)}</select></label>
    <label class="campo"><span>PIN personal</span><input type="password" name="pin" required autofocus ${raw(PIN_ATTRS)}></label>
    <p class="error-form" role="alert" hidden></p>
    <button class="btn" type="submit">Entrar</button>
    <p class="suave pie-acceso">${EDICION_PNT}</p>
  </form></div>`;
  const form = raiz.querySelector('form');
  form.pin.focus();
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const d = leerForm(form);
    const v = await validarPin(d.usuario, d.pin);
    if (v.error) { const p = form.querySelector('.error-form'); p.textContent = v.error; p.hidden = false; form.pin.value = ''; form.pin.focus(); return; }
    localStorage.setItem('spd-ultimo-usuario', v.u.id);
    iniciar(v.u);
    ultimaActividad = Date.now();
    auditar('Acceso');
    montar();
  });
}

function montar() {
  raiz.innerHTML = html`<div class="marco">
    <aside class="lateral">
      <div class="marca"><b>SPD</b><span>Preparación y control</span></div>
      <nav>${MENU.map(([id, t]) => html`<a href="#/${id}" data-vista="${id}">${t}</a>`)}</nav>
      <div class="lateral-pie">
        <span class="quien">${sesion.nombre}</span>
        <button class="btn-lateral" type="button" id="bloquear">Bloquear</button>
      </div>
    </aside>
    <main id="vista" tabindex="-1"></main>
  </div>`;
  raiz.querySelector('#bloquear').onclick = () => { auditar('Bloqueo'); acceso(); };
  navegar();
}

async function navegar() {
  if (!sesion) return;
  const [, nombre = 'inicio', ...args] = location.hash.split('/');
  const vista = VISTAS[nombre] || VISTAS.inicio;
  const main = document.getElementById('vista');
  if (!main) return;
  document.querySelectorAll('.lateral nav a').forEach(a => a.classList.toggle('activo', a.dataset.vista === (VISTAS[nombre] ? nombre : 'inicio')));
  const cont = document.createElement('div');
  cont.className = 'pagina';
  main.replaceChildren(cont);
  main.scrollTop = 0; window.scrollTo(0, 0);
  try { await vista.render(cont, args.map(decodeURIComponent)); }
  catch (e) { console.error(e); cont.innerHTML = html`<div class="caja error"><b>No se ha podido mostrar esta pantalla.</b> ${e.message}</div>`; }
}

window.addEventListener('hashchange', navegar);
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => { ultimaActividad = Date.now(); }, { passive: true });
setInterval(() => {
  if (sesion && Date.now() - ultimaActividad > MINUTOS_BLOQUEO * 60000) { toast('Sesión bloqueada por inactividad', 'aviso'); acceso(); }
}, 20000);

arrancar();
