// Lectura del código Datamatrix (GS1) de los envases: código de producto, nº de serie, lote y caducidad.
// Los lectores USB escriben el contenido como si fuera un teclado. El separador de campos (GS, ASCII 29)
// a veces llega y a veces no, así que se prueban todas las divisiones posibles y se elige la coherente.

export const GS = '\x1d';
const FIJOS = { '00': 18, '01': 14, '02': 14, '11': 6, '13': 6, '15': 6, '17': 6 };
const VARIABLES = { '10': 20, '21': 20, '240': 30, '710': 20, '711': 20, '712': 20, '713': 20, '714': 20 };

function gtinValido(g) {
  let s = 0;
  for (let i = 0; i < 13; i++) s += Number(g[i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (s % 10)) % 10 === Number(g[13]);
}
function fechaValida(v) {
  const m = Number(v.slice(2, 4)), d = Number(v.slice(4, 6));
  return m >= 1 && m <= 12 && d <= 31;
}
function aISO(v) {
  const a = 2000 + Number(v.slice(0, 2)), m = Number(v.slice(2, 4));
  let d = Number(v.slice(4, 6));
  if (d === 0) d = new Date(a, m, 0).getDate(); // día 00 = último día del mes
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function dividir(s, acc, salida) {
  if (salida.length > 200) return;
  if (s === '') { salida.push(acc); return; }
  if (s[0] === GS) { dividir(s.slice(1), acc, salida); return; }
  for (const n of [2, 3]) {
    const ai = s.slice(0, n);
    if (ai in acc) continue;
    if (FIJOS[ai]) {
      const v = s.slice(n, n + FIJOS[ai]);
      if (v.length !== FIJOS[ai] || !/^\d+$/.test(v)) continue;
      if (ai === '01' && !gtinValido(v)) continue;
      if ('11 13 15 17'.includes(ai) && !fechaValida(v)) continue;
      dividir(s.slice(n + FIJOS[ai]), { ...acc, [ai]: v }, salida);
    } else if (VARIABLES[ai]) {
      const resto = s.slice(n);
      const corte = resto.indexOf(GS);
      if (corte >= 0) {
        if (corte >= 1 && corte <= VARIABLES[ai]) dividir(resto.slice(corte + 1), { ...acc, [ai]: resto.slice(0, corte) }, salida);
      } else {
        for (let k = Math.min(VARIABLES[ai], resto.length); k >= 1; k--) dividir(resto.slice(k), { ...acc, [ai]: resto.slice(0, k) }, salida);
      }
    }
  }
}

// Código nacional a partir del GTIN español (847000 + CN de 6 cifras + dígito de control) o del campo 712.
function codigoNacional(c) {
  const g = c['01'];
  if (g && g.startsWith('0847000')) return g.slice(7, 13);
  const n = c['712'];
  if (n && /^\d{6,7}$/.test(n)) return n.slice(0, 6);
  return '';
}

export function leerCodigo(bruto) {
  let s = String(bruto || '').trim().replace(/^\](d2|Q3|C1|e0)/i, '');
  if (!s) return null;
  // Texto legible con paréntesis: (01)0847000...(17)...
  if (/^\(\d{2,4}\)/.test(s)) s = s.replace(/\((\d{2,4})\)/g, (m, ai, pos) => (pos === 0 ? '' : GS) + ai);
  // Código de barras lineal del envase (EAN-13) o código nacional tecleado
  if (/^847000\d{7}$/.test(s)) return { cn: s.slice(6, 12), soloCN: true };
  if (/^\d{6,7}$/.test(s)) return { cn: s.slice(0, 6), soloCN: true };

  const salida = [];
  dividir(s, {}, salida);
  const validas = salida.filter(c => c['01']);
  if (!validas.length) return null;
  const puntos = c => ['01', '17', '10', '21'].filter(k => c[k]).length;
  validas.sort((a, b) => puntos(b) - puntos(a));
  const mejor = validas[0];
  const empatadas = validas.filter(c => puntos(c) === puntos(mejor));
  const distintas = new Set(empatadas.map(c => `${c['10']}|${c['17']}|${c['21']}`)).size;
  return {
    gtin: mejor['01'],
    cn: codigoNacional(mejor),
    lote: mejor['10'] || '',
    caducidad: mejor['17'] ? aISO(mejor['17']) : '',
    serie: mejor['21'] || '',
    dudoso: distintas > 1, // sin separadores hay más de una lectura posible: hay que cotejar con el envase
  };
}

// En un campo de lectura, convierte la pulsación con la que el lector envía el separador GS en el carácter real.
export function capturarSeparador(input) {
  input.addEventListener('keydown', e => {
    const esGS = e.key === GS || e.keyCode === 29 || (e.ctrlKey && (e.key === ']' || e.code === 'BracketRight'));
    if (!esGS) return;
    e.preventDefault();
    const i = input.selectionStart ?? input.value.length;
    input.value = input.value.slice(0, i) + GS + input.value.slice(input.selectionEnd ?? i);
    input.setSelectionRange(i + 1, i + 1);
  });
}
