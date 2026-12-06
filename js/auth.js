// Usuarios, PIN personal y firma de registros.
import { db, setActor } from './db.js';
import { html, raw, modal, derivar, sal } from './util.js';

export let sesion = null;

export const PIN_ATTRS = 'inputmode="numeric" pattern="[0-9]{4,8}" minlength="4" maxlength="8" autocomplete="off" title="De 4 a 8 cifras"';

export async function crearPin(pin) { const s = sal(); return { sal: s, hash: await derivar(pin, s) }; }

// Tras 5 PIN erróneos seguidos se bloquea al usuario un rato, cada vez más largo.
const fallos = {};
function espera(id) { const f = fallos[id]; return f && f.n >= 5 && Date.now() < f.hasta ? Math.ceil((f.hasta - Date.now()) / 1000) : 0; }

export async function validarPin(idUsuario, pin) {
  const seg = espera(idUsuario);
  if (seg) return { error: `Demasiados intentos. Espera ${seg} segundos.` };
  const u = await db.get('usuarios', idUsuario);
  if (!u || !u.activo) return { error: 'Usuario no válido.' };
  if ((await derivar(pin, u.sal)) !== u.hash) {
    const f = fallos[idUsuario] ||= { n: 0, hasta: 0 };
    f.n++;
    if (f.n >= 5) f.hasta = Date.now() + 30000 * Math.min(16, 2 ** (f.n - 5));
    return { error: 'PIN incorrecto.' };
  }
  delete fallos[idUsuario];
  return { u };
}

export function iniciar(u) { sesion = { id: u.id, nombre: u.nombre, tipo: u.tipo }; setActor(u.nombre); }
export function cerrarSesion() { sesion = null; setActor('sistema'); }

export async function usuariosActivos(soloFarmaceuticos = false) {
  const us = (await db.todos('usuarios')).filter(u => u.activo && (!soloFarmaceuticos || u.tipo === 'farmaceutico'));
  return us.sort((a, b) => a.nombre.localeCompare(b.nombre));
}

// Pide quién firma y su PIN. Devuelve el usuario que ha firmado, o null si se cancela.
export async function pedirFirma({ titulo, texto, soloFarmaceuticos = true, extra = '' }) {
  const us = await usuariosActivos(soloFarmaceuticos);
  if (!us.length) { await modal({ titulo: 'No se puede firmar', cuerpo: html`<p>No hay ningún farmacéutico dado de alta. Añádelo en Ajustes.</p>`, aceptar: 'Entendido', cancelar: '' }); return null; }
  const pre = us.find(u => u.id === sesion?.id) ? sesion.id : us[0].id;
  let firmante = null;
  const r = await modal({
    titulo, aceptar: 'Firmar', ancho: '460px',
    cuerpo: html`${texto ? html`<p>${texto}</p>` : ''}${raw(String(extra))}
      <label class="campo"><span>Quién firma</span><select name="usuario">${us.map(u => html`<option value="${u.id}"${u.id === pre ? raw(' selected') : ''}>${u.nombre}</option>`)}</select></label>
      <label class="campo"><span>PIN personal</span><input type="password" name="pin" required ${raw(PIN_ATTRS)}></label>`,
    alAbrir: d => d.querySelector('[name=pin]').focus(),
    validar: async datos => {
      const v = await validarPin(datos.usuario, datos.pin);
      if (v.error) return v.error;
      firmante = v.u;
      return null;
    },
  });
  if (!r || !firmante) return null;
  return { id: firmante.id, nombre: firmante.nombre, colegiado: firmante.colegiado || '', datos: r };
}
