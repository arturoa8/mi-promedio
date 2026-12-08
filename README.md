# Mi promedio

Calculadora de promedio ponderado universitario. Funciona en el celular, se puede
instalar y no necesita conexión. Tus notas se guardan solo en tu dispositivo.

## Uso

1. Crea un ciclo y agrega tus cursos con sus créditos.
2. Escribe el peso y la nota de cada evaluación (deja vacías las pendientes).
3. Toca la portada de un ciclo para ver y editar sus cursos. En la barra de cada
   curso, el ancho es el peso de la evaluación; el relleno y el número, tu nota.
   En una evaluación sin nota aparece, en naranja y punteado, lo que necesitas
   para aprobar (o para la nota que quieras). Con **≈** pones la que esperas, en
   verde: se recalcula lo demás y el número grande pasa a ser el promedio
   **proyectado**. Sobre el promedio puedes cambiar entre proyectado, solo notas
   reales, o hasta el último ciclo que ya tiene todas sus notas.
4. Arriba puedes promediar toda la carrera, los últimos 3 ciclos o los que elijas.
   Un ciclo cuenta como verano si su nombre contiene "verano".
5. En **Ajustes** puedes cambiar la nota aprobatoria, la máxima y el redondeo.
   Cada examen se redondea al entero (12.6 cuenta como 13). Si un profesor no
   redondea, márcalo dentro de ese curso; en Ajustes se desactiva para todos.
6. En **Respaldo** exporta una copia de tus notas de vez en cuando.
7. Si estudias en la Ulima, **Pegar mi récord** carga todos tus ciclos: copia la
   tabla del récord académico en el portal y pégala. Reemplaza lo que tengas.

## Instalar

- iPhone (Safari): Compartir → Agregar a inicio.
- Android (Chrome): menú ⋮ → Instalar aplicación.

## Formato del respaldo

```json
{"cycles":[{"n":"Ciclo","m":[
  {"n":"Curso con nota final","c":3,"g":15},
  {"n":"Curso por evaluaciones","c":4,"e":"40:14 60:","en":["Parcial","Final"]}
]}],
"settings":{"pass":11,"max":20,"rounding":"int","parts":true}}
```

`e` es `peso:nota` por evaluación (peso en %, nota vacía = pendiente). `x` son
las notas esperadas, en el mismo orden (`""` = ninguna). `en`, `x`,
`exact` (`true` = ese curso no redondea sus exámenes) y `settings` son opcionales.

## Desarrollo

HTML, CSS y JavaScript sin dependencias. Para probarlo:

```bash
python3 -m http.server 8000
```

Si agregas un archivo nuevo, inclúyelo en la lista `FILES` de `sw.js`.
