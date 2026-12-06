// Ajustes: farmacia, declaración responsable, personal, copia de seguridad y registro de actividad.
import { db, auditar, exportarTodo, importarTodo, comprobarAuditoria } from '../db.js';
import { html, raw, campo, modal, confirmar, acciones, toast, hoy, ff, ffh, uid, sumarAnios, cifrar, descifrar, descargar } from '../util.js';
import { sesion, pedirFirma, crearPin, PIN_ATTRS } from '../auth.js';
import { PLAZOS, EDICION_PNT } from '../pnt.js';
import * as I from '../impresion.js';

export async function render(el) {
  let cfg, usuarios;
  const guardarCfg = async (d, accion) => { cfg = { ...cfg, ...d, id: 'farmacia' }; await db.put('config', cfg); auditar(accion); await pinta(); };

  acciones(el, {
    farmacia: async () => {
      const d = await modal({ titulo: 'Datos de la farmacia', ancho: '760px',
        cuerpo: html`<div class="rejilla">
          ${campo('Nombre de la farmacia', 'nombre', cfg.nombre, { req: true, clase: 'c2' })}${campo('Nº de farmacia', 'numero', cfg.numero)}${campo('NICA', 'nica', cfg.nica)}
          ${campo('Dirección', 'direccion', cfg.direccion, { clase: 'c2' })}${campo('Población', 'poblacion', cfg.poblacion)}${campo('Provincia', 'provincia', cfg.provincia)}
          ${campo('Teléfono', 'telefono', cfg.telefono, { tipo: 'tel' })}${campo('Móvil', 'movil', cfg.movil, { tipo: 'tel' })}${campo('Email', 'email', cfg.email, { tipo: 'email', clase: 'c2' })}
          ${campo('DNI del titular', 'titularDni', cfg.titularDni)}
          ${campo('Termohigrómetro (ID o modelo)', 'medidor', cfg.medidor, { clase: 'c2' })}
          ${campo('Ancho de la etiqueta (mm)', 'etiquetaAncho', cfg.etiquetaAncho || 100, { tipo: 'number', attrs: 'min="50" max="190"' })}</div>
          ${campo('Buscar el nombre de los medicamentos en CIMA (AEMPS) al leer un código nacional. Solo se envía el código, nunca datos del paciente.', 'cima', cfg.cima !== false, { tipo: 'check' })}` });
      if (d) await guardarCfg(d, 'Datos de la farmacia modificados');
    },
    requisitos: async () => {
      const d = await modal({ titulo: 'Declaración responsable y seguro', ancho: '620px',
        cuerpo: html`<p class="suave">La declaración responsable se presenta antes de iniciar la actividad, y de nuevo si cambia la normativa, la titularidad, las instalaciones o el sistema de preparación. Se recomienda renovarla cada ${PLAZOS.declaracionAnios} años.</p>
          <div class="rejilla">${campo('Fecha de la última declaración responsable', 'declaracionFecha', cfg.declaracionFecha, { tipo: 'date', clase: 'c2' })}
            ${campo('Sistema de preparación', 'sistema', cfg.sistema || 'Manual', { tipo: 'select', clase: 'c2', opciones: ['Manual', 'Semiautomático', 'Automático'] })}
            ${campo('Aseguradora', 'seguroCompania', cfg.seguroCompania, { clase: 'c2' })}${campo('Nº de póliza', 'seguroPoliza', cfg.seguroPoliza)}${campo('Vencimiento', 'seguroVence', cfg.seguroVence, { tipo: 'date' })}</div>` });
      if (d) await guardarCfg(d, 'Requisitos del servicio modificados');
    },
    impM: async () => I.previa('Anexo M · Declaración responsable', I.declaracionM(await I.datosFarmacia())),
    impN: async () => {
      const d = await modal({ titulo: 'Comunicación de cese', ancho: '420px', aceptar: 'Ver documento', cuerpo: campo('Fecha de efecto del cese', 'fecha', '', { tipo: 'date' }) });
      if (d) I.previa('Anexo N · Cese de actividad', I.ceseN(await I.datosFarmacia(), d.fecha));
    },
    impPersonal: async () => I.previa('Personal implicado en el PNT', I.implicados(usuarios.filter(u => u.activo), await I.datosFarmacia())),
    usuario: async ({ id }) => {
      const u = id ? usuarios.find(x => x.id === id) : null;
      const v = u || { tipo: 'farmaceutico', activo: true };
      const d = await modal({ titulo: u ? u.nombre : 'Nueva persona', ancho: '680px', aceptar: 'Continuar',
        cuerpo: html`<div class="rejilla">${campo('Nombre y apellidos', 'nombre', v.nombre, { req: true, clase: 'c2' })}
          ${campo('Puesto', 'tipo', v.tipo, { tipo: 'select', opciones: [['farmaceutico', 'Farmacéutico/a'], ['tecnico', 'Técnico u otro personal']], ayuda: 'Solo los farmacéuticos firman hojas de trabajo.' })}
          ${campo('Nº de colegiado', 'colegiado', v.colegiado)}
          ${campo('Función en el procedimiento', 'funcion', v.funcion, { clase: 'c2', attrs: 'placeholder="Elaborador y verificador"' })}
          ${campo('Última formación en SPD', 'formacion', v.formacion, { tipo: 'date', clase: 'c2', ayuda: `Debe actualizarse como mínimo cada ${PLAZOS.formacionAnios} años.` })}</div>
          ${campo('Es titular de la farmacia', 'titular', v.titular, { tipo: 'check' })}
          ${campo('En activo', 'activo', v.activo, { tipo: 'check' })}
          ${u ? '' : html`<div class="rejilla">${campo('PIN personal (4 a 8 cifras)', 'pin', '', { tipo: 'password', req: true, clase: 'c2', attrs: PIN_ATTRS })}${campo('Repite el PIN', 'pin2', '', { tipo: 'password', req: true, clase: 'c2', attrs: PIN_ATTRS })}</div>`}`,
        validar: x => {
          if (!u && x.pin !== x.pin2) return 'Los dos PIN no coinciden.';
          const quedan = usuarios.filter(o => o.id !== u?.id && o.activo && o.tipo === 'farmaceutico').length + (x.activo && x.tipo === 'farmaceutico' ? 1 : 0);
          return quedan ? null : 'Tiene que quedar al menos un farmacéutico en activo.';
        } });
      if (!d) return;
      const f = await pedirFirma({ titulo: 'Autorizar el cambio', texto: 'Un farmacéutico debe autorizar los cambios de personal.' });
      if (!f) return;
      const { pin, pin2, ...datos } = d;
      const nuevo = u ? { ...u, ...datos } : { id: uid(), alta: hoy(), ...datos, ...(await crearPin(pin)) };
      await db.put('usuarios', nuevo);
      auditar(u ? 'Personal modificado' : 'Alta de personal', nuevo.nombre, `Autoriza ${f.nombre}`);
      await pinta();
    },
    pin: async ({ id }) => {
      const u = usuarios.find(x => x.id === id);
      const propio = u.id === sesion.id;
      const f = await pedirFirma({ titulo: `Nuevo PIN para ${u.nombre}`, texto: propio ? 'Confirma primero con tu PIN actual.' : 'Un farmacéutico debe autorizar el cambio con su propio PIN.',
        extra: html`<div class="rejilla">${campo('PIN nuevo', 'nuevo', '', { tipo: 'password', req: true, clase: 'c2', attrs: PIN_ATTRS })}${campo('Repite el PIN nuevo', 'nuevo2', '', { tipo: 'password', req: true, clase: 'c2', attrs: PIN_ATTRS })}</div>` });
      if (!f) return;
      if (f.datos.nuevo !== f.datos.nuevo2) { toast('Los dos PIN no coinciden. No se ha cambiado.', 'error'); return; }
      await db.put('usuarios', { ...u, ...(await crearPin(f.datos.nuevo)) });
      auditar('Cambio de PIN', u.nombre, `Autoriza ${f.nombre}`);
      toast('PIN cambiado.'); await pinta();
    },
    exportar: async () => {
      const d = await modal({ titulo: 'Copia de seguridad', ancho: '520px', aceptar: 'Descargar copia',
        cuerpo: html`<p>Se descargará un archivo con todos los datos. Guárdalo fuera de este ordenador (un disco externo o la copia habitual de la farmacia).</p>
          ${campo('Contraseña para cifrar la copia', 'clave', '', { tipo: 'password', req: true, attrs: 'minlength="8" autocomplete="new-password"', ayuda: 'Mínimo 8 caracteres. Sin ella no se podrá recuperar la copia: apúntala en lugar seguro.' })}
          ${campo('Repite la contraseña', 'clave2', '', { tipo: 'password', req: true, attrs: 'autocomplete="new-password"' })}`,
        validar: x => x.clave !== x.clave2 ? 'Las contraseñas no coinciden.' : null });
      if (!d) return;
      cfg = { ...cfg, ultimaCopia: hoy() }; await db.put('config', cfg);
      await auditar('Copia de seguridad descargada');
      const copia = await cifrar(JSON.stringify(await exportarTodo()), d.clave);
      descargar(`copia-spd-${hoy()}.spd`, JSON.stringify({ app: 'spd-pnt', ...copia }));
      toast('Copia descargada.'); await pinta();
    },
    importar: async () => {
      const d = await modal({ titulo: 'Restaurar una copia', ancho: '540px', aceptar: 'Restaurar', peligro: true,
        cuerpo: html`<div class="caja error">Restaurar <b>sustituye todos los datos actuales</b> de este equipo por los de la copia. Haz antes una copia de lo que hay ahora.</div>
          <label class="campo"><span>Archivo de copia (.spd)</span><input type="file" id="archivo" accept=".spd,.json" required></label>
          ${campo('Contraseña de la copia', 'clave', '', { tipo: 'password', req: true })}`,
        validar: async (x, form) => {
          try {
            const o = JSON.parse(await form.querySelector('#archivo').files[0].text());
            if (o.app !== 'spd-pnt') return 'El archivo no es una copia de esta aplicación.';
            let datos;
            try { datos = JSON.parse(o.cifrado ? await descifrar(o, x.clave) : JSON.stringify(o)); } catch { return 'Contraseña incorrecta o archivo dañado.'; }
            if (!datos.datos?.usuarios?.length) return 'La copia no contiene usuarios: no se puede restaurar.';
            form._copia = datos;
            return null;
          } catch { return 'No se puede leer el archivo.'; }
        },
        alAbrir: (dlg, form) => { importar._form = form; } });
      if (!d) return;
      const datos = importar._form._copia;
      const f = await pedirFirma({ titulo: 'Autorizar la restauración', texto: `Se van a sustituir todos los datos por los de la copia del ${ffh(datos.fecha)}.` });
      if (!f) return;
      await importarTodo(datos);
      await auditar('Copia de seguridad restaurada', ffh(datos.fecha), `Autoriza ${f.nombre}`);
      location.hash = '#/inicio'; location.reload();
    },
    integridad: async () => {
      const r = await comprobarAuditoria();
      toast(r.ok ? `Registro de actividad íntegro: ${r.total} apuntes encadenados correctamente.` : `El registro de actividad está alterado a partir del apunte nº ${r.fallo}.`, r.ok ? 'ok' : 'error');
    },
  });
  const importar = {};

  async function pinta() {
    [cfg, usuarios] = await Promise.all([db.get('config', 'farmacia'), db.todos('usuarios')]);
    cfg ||= { id: 'farmacia' };
    usuarios.sort((a, b) => (b.activo ? 1 : 0) - (a.activo ? 1 : 0) || a.nombre.localeCompare(b.nombre));
    const apuntes = (await db.todos('auditoria')).slice(-60).reverse();
    const persistente = await navigator.storage?.persisted?.().catch(() => false);
    const dato = (t, v) => html`<div><dt>${t}</dt><dd>${v || raw('<span class="suave">—</span>')}</dd></div>`;
    const prox = cfg.declaracionFecha ? sumarAnios(cfg.declaracionFecha, PLAZOS.declaracionAnios) : '';
    el.innerHTML = html`<header class="cab"><div><h1>Ajustes</h1><p class="suave">${EDICION_PNT}</p></div></header>
      <section class="tarjeta"><div class="cab-seccion"><h2>Farmacia</h2><button class="btn sec" data-a="farmacia">Editar</button></div><dl class="datos">
        ${dato('Nombre', cfg.nombre)}${dato('Nº de farmacia', cfg.numero)}${dato('NICA', cfg.nica)}${dato('Dirección', [cfg.direccion, cfg.poblacion, cfg.provincia].filter(Boolean).join(', '))}
        ${dato('Teléfonos', [cfg.telefono, cfg.movil].filter(Boolean).join(' · '))}${dato('Email', cfg.email)}${dato('Termohigrómetro', cfg.medidor)}${dato('Consulta a CIMA', cfg.cima !== false ? 'Activada' : 'Desactivada')}</dl></section>

      <section class="tarjeta"><div class="cab-seccion"><h2>Requisitos para prestar el servicio</h2><button class="btn sec" data-a="requisitos">Editar</button></div><dl class="datos">
        ${dato('Declaración responsable', cfg.declaracionFecha ? `Presentada el ${ff(cfg.declaracionFecha)}. Renovar antes del ${ff(prox)}` : '')}${dato('Sistema de preparación', cfg.sistema || 'Manual')}
        ${dato('Seguro de responsabilidad civil', [cfg.seguroCompania, cfg.seguroPoliza && `póliza ${cfg.seguroPoliza}`, cfg.seguroVence && `vence el ${ff(cfg.seguroVence)}`].filter(Boolean).join(' · '))}</dl>
        <div class="fila-acc"><button class="btn sec" data-a="impM">Declaración responsable (anexo M)</button><button class="btn sec" data-a="impN">Comunicación de cese (anexo N)</button></div></section>

      <section class="tarjeta"><div class="cab-seccion"><h2>Personal implicado</h2><button class="btn" data-a="usuario">Añadir persona</button><button class="btn sec" data-a="impPersonal">Imprimir</button></div>
        <table class="tabla"><thead><tr><th>Nombre</th><th>Puesto</th><th>Función</th><th>Formación en SPD</th><th></th></tr></thead><tbody>
        ${usuarios.map(u => html`<tr class="${u.activo ? '' : 'apagada'}"><td><b>${u.nombre}</b>${u.titular ? html` <span class="insignia info">Titular</span>` : ''}${u.activo ? '' : html` <span class="insignia neutro">Inactivo</span>`}<br><small class="suave">${u.colegiado ? `Col. ${u.colegiado}` : ''}</small></td>
          <td>${u.tipo === 'farmaceutico' ? 'Farmacéutico/a' : 'Técnico u otro'}</td><td>${u.funcion}</td><td>${u.formacion ? ff(u.formacion) : html`<span class="insignia aviso">Sin anotar</span>`}</td>
          <td class="acc"><button class="btn mini sec" data-a="usuario" data-id="${u.id}">Editar</button><button class="btn mini sec" data-a="pin" data-id="${u.id}">Cambiar PIN</button></td></tr>`)}</tbody></table></section>

      <section class="tarjeta"><h2>Copia de seguridad</h2>
        <p>Los datos están <b>solo en este equipo</b>, dentro del navegador. Si se borran los datos del navegador o se estropea el ordenador, se pierden. ${cfg.ultimaCopia ? html`Última copia: <b>${ff(cfg.ultimaCopia)}</b>.` : html`<b>Todavía no hay ninguna copia.</b>`}</p>
        <p class="suave">${persistente ? 'El navegador ha marcado estos datos como permanentes: no los borrará por falta de espacio.' : 'El navegador aún no garantiza conservar estos datos si falta espacio. Instalar la aplicación ayuda; la copia de seguridad es la garantía real.'}
          La documentación debe conservarse al menos ${PLAZOS.conservacionAnios} año tras la prestación del servicio.</p>
        <div class="fila-acc"><button class="btn" data-a="exportar">Descargar copia</button><button class="btn sec" data-a="importar">Restaurar una copia</button></div></section>

      <section class="tarjeta"><div class="cab-seccion"><h2>Registro de actividad</h2><button class="btn sec" data-a="integridad">Comprobar integridad</button></div>
        <p class="suave">Cada apunte queda encadenado al anterior, de modo que no se puede alterar ni borrar uno sin que se note. Se muestran los últimos 60.</p>
        <ul class="historial">${apuntes.map(a => html`<li><time>${ffh(a.ts)}</time><span><b>${a.accion}</b>${a.ref ? html` · ${a.ref}` : ''}${a.detalle ? html`<br><small class="suave">${a.detalle.length > 90 ? a.detalle.slice(0, 90) + '…' : a.detalle}</small>` : ''}</span><small>${a.usuario}</small></li>`)}</ul></section>`;
  }
  await pinta();
}
