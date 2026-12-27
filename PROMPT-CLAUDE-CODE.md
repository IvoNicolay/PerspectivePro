# Cómo arrancar PerspectivePro en Claude Code

## 1. Antes de pegar el prompt (una sola vez, en la terminal)

Desde la carpeta `perspectivepro`:

```bash
git init
npm install
npx playwright install chromium
cp .env.example .env        # pegar adentro la clave creada en Google AI Studio
claude mcp list             # tiene que aparecer "higgsfield"
claude --permission-mode plan
```

Higgsfield ya está configurado en `.mcp.json`. Al abrir, Claude Code pide aprobar ese
servidor: aceptar. Después escribir `/mcp`, elegir `higgsfield` e iniciar sesión en el navegador.

Si no aparece, salir de Claude Code y ejecutar:

```bash
claude mcp add --scope project --transport http higgsfield https://mcp.higgsfield.ai/mcp
```

Hace falta también `ffmpeg` instalado (`ffmpeg -version`).

## 2. Prompt para pegar en modo plan

```text
Vas a planificar y después construir el prototipo inicial de la web de PerspectivePro, un
estudio uruguayo que convierte planos de obra en renders, video y documentos de venta.
Quien visita es el socio o gerente comercial de una desarrolladora que tiene que vender un
edificio que todavía no existe. La acción principal es "Pedir presupuesto".

Estás en modo plan: leé, preguntá lo indispensable y presentame un plan. No escribas
archivos, no generes imágenes ni videos y no gastes créditos hasta que lo apruebe.

LEÉ PRIMERO
- CLAUDE.md y DESIGN.md: reglas y sistema de diseño. Mandan sobre todo lo demás.
- contexto/stitch/inicio y contexto/stitch/proyecto: code.html, screen.png e images/. Es el
  punto de partida visual y de textos.
- contexto/modelo3d/index.html: edificio ficticio "Arrayán" en Three.js, con 20 unidades,
  planos, cortes e interiores. Es la única fuente de verdad de la forma.
- herramientas/capturar.mjs: saca seis tomas fijas de ese modelo en 16:9 y 9:16.
- contexto/referencia/: si hay capturas o video, definen la interacción y corrigen lo que
  digo abajo. Si está vacío, seguí la descripción de este prompt.

CONFIGURACIÓN QUE TENÉS QUE COMPROBAR
1. MCP de Higgsfield: servidor HTTP https://mcp.higgsfield.ai/mcp, declarado en .mcp.json,
   con inicio de sesión por /mcp. Listá sus herramientas y consultá, sin generar nada: saldo,
   modelos de video disponibles, cuáles aceptan imagen inicial y final, cómo se suben
   archivos locales y cuánto cuesta un clip de 5 s a 1080p. No supongas nombres ni precios.
   Si no está conectado, decime qué comando correr y seguí planificando el resto.
2. Google AI Studio: clave GEMINI_API_KEY en .env, solo para scripts locales de Node con el
   paquete @google/genai. Modelo previsto: gemini-nano-banana-2.1. Confirmá el nombre y la
   forma de llamada en https://ai.google.dev/gemini-api/docs/image-generation. Comprobá que
   la variable exista sin mostrar su valor.
3. ffmpeg y Playwright.

LA INTERACCIÓN CENTRAL
Al hacer scroll, el visitante recorre un solo edificio. La sección queda fija a pantalla
completa y el scroll maneja la cámara; al subir, vuelve atrás. Paradas:
  01 fachada    "Mostrá tu obra antes de construirla." + Pedir presupuesto
  02 terraza    acercamiento al piso 3
  03 living     entrada a la unidad 301
  04 cocina     recorrido interior
  05 corte      cortina lineal al edificio cortado en el piso 3
  06 planta     vista desde arriba, donde el recorrido se detiene
En la parada 06 el plano se vuelve interactivo: al pasar o tocar una unidad se resalta y
muestra dormitorios, metros, orientación y estado; un botón "Explorar en 3D" abre el modelo.
Cada parada lleva un texto corto y un rótulo tipo cajetín: proyecto, vista, estado.

Implementación esperada:
- Secuencia de cuadros WebP dibujada en <canvas>, controlada por la posición del scroll.
  Justificá en el plan si preferís video con un cuadro clave por fotograma.
- Primer cuadro inmediato y visible sin JavaScript. El resto se carga por tramos, primero el
  más cercano. Nunca una pantalla de carga que tape la web.
- Celular: secuencia vertical propia o imágenes fijas por parada, y menos cuadros.
- Con prefers-reduced-motion: seis imágenes fijas con sus textos, sin sección fija.
- Teclado, lector de pantalla y un enlace "Saltar el recorrido".
- Zonas del plano dibujadas en SVG encima de la imagen, con las medidas del modelo.

CÓMO SE HACEN LAS IMÁGENES Y LOS VIDEOS
A. Base, sin costo: `npm run tomas` genera assets/base. Ampliá el script para sacar también,
   con la misma cámara, una versión arcilla (todo gris claro) y una de líneas. Armá además
   una secuencia provisoria moviendo la cámara del modelo por las mismas seis paradas.
B. Fotorrealismo con Gemini, script herramientas/realismo.mjs: entra la toma base y sale la
   misma imagen con materiales, luz y vegetación creíbles. Instrucción fija para cada imagen:
   "Conservá exactamente cámara, encuadre, cantidad de niveles, aberturas, balcones, muros y
   posición de muebles. Mejorá solo materiales, luz natural, vegetación, vidrio y textura.
   No agregues texto, carteles, logos ni personas identificables."
   Usá la primera imagen aprobada como referencia de estilo de las demás. Guardá también
   prompt, modelo y fecha. Empezá solo con 01-fachada y mostrámela junto a la base.
   Las imágenes de Gemini llevan marca de agua invisible SynthID: no intentes quitarla.
C. Movimiento con Higgsfield: cuatro clips de 5 s con imagen inicial y final aprobadas:
   01→02, 02→03, 03→04 y 05→06. El cuadro final de uno es el inicial del siguiente. Un solo
   movimiento de cámara por clip, lento y continuo, sin cortes ni audio. Entre 04 y 05 no se
   genera nada: va la cortina lineal. Probá primero 01→02, el más simple, y esperá mi
   aprobación antes de los otros tres.
D. Control: sacá un cuadro por segundo de cada clip y comparalo con las tomas base. Contá
   niveles, aberturas y balcones. Si cambió la forma, descartá. Si un clip falla dos veces,
   usá la secuencia provisoria del modelo para ese tramo y avisame.

Gemini mejora imágenes, no la geometría 3D. Para que el modelo interactivo se vea mejor,
proponé como paso posterior texturas repetibles, mejor iluminación e interiores más ricos.

QUÉ TOMAR DE STITCH
Mantené composición, tipografía, líneas, tabla de packs, línea de proceso, control de
fidelidad y pie tipo cajetín. Rehacé el código limpio en componentes; no copies el HTML.
Corregí estos problemas que ya detectamos:
- El comparador Plano/Modelo/Render muestra tres edificios distintos. Rehacelo con líneas,
  arcilla y render de la misma toma 01-fachada. Es la prueba de lo que vende el estudio.
- Carteles "AURORA" y "ALTURA POCITOS" y nombres distintos por imagen. El proyecto principal
  pasa a ser "Edificio Arrayán", con los datos del modelo.
- Los otros proyectos solo pueden aparecer como ilustraciones de demostración: quitá los
  carteles y no digas que salieron de documentación municipal.
- Botones de reproducir sin video. Se enlazan a un video real o se quitan.
- Tres imágenes cargadas desde googleusercontent y una incrustada en base64: usá archivos
  locales. Los planos con rótulos en inglés se reemplazan por los del modelo.
- Tailwind desde CDN: compilarlo en el proyecto.
- El formulario dice "Solicitud registrada" sin enviar nada. Hasta definir el destino, tiene
  que decir que es un prototipo y no simular el envío.
- Textos muy chicos: mínimo 14 px, contraste AA.

ALCANCE DEL PROTOTIPO
Páginas: inicio, /proyectos/arrayan y /modelo (el modelo 3D, cargado solo al abrirlo).
Base propuesta: Astro, TypeScript, Tailwind compilado y GSAP ScrollTrigger. Si proponés otra
cosa, explicá por qué en dos líneas. Fuera de alcance: panel, usuarios, pagos, publicación.
Los precios de Stitch se muestran tal cual y los confirmo antes de publicar.

ETAPAS, CON PAUSA AL FINAL DE CADA UNA
1. Base del proyecto, tokens de DESIGN.md y las páginas de Stitch corregidas.
2. Recorrido con la secuencia provisoria del modelo y plano interactivo. Costo: cero créditos.
   Acá valido la interacción.
3. Fotorrealismo: primero una imagen, después las seis y el comparador.
4. Clips de Higgsfield: primero uno, después el resto. Reemplazan la secuencia provisoria sin
   tocar el código, mediante un archivo que describa los tramos.
5. Celular, accesibilidad, rendimiento y revisión final con capturas.

CRITERIOS DE ACEPTACIÓN
- El recorrido avanza y retrocede sin saltos en 1440x900 y 390x844.
- Contenido principal visible en menos de 2,5 s con 4G simulada. Carga inicial menor a
  1,5 MB; cada tramo de escritorio menor a 6 MB y de celular menor a 2,5 MB.
- Sin errores en consola, sin desplazamiento horizontal y sin recursos de otros dominios
  salvo tipografías.
- Las tres imágenes del comparador coinciden al superponerlas.
- Ninguna clave aparece en dist/ ni en el historial de git.

TU PLAN TIENE QUE INCLUIR
1. Lo que comprobaste de Higgsfield, Gemini y las herramientas locales, y lo que falta.
2. Estructura de carpetas y componentes.
3. Guion del recorrido: por parada, porcentaje de scroll, texto y cuadros.
4. Tabla de generaciones: etapa, modelo, cantidad, reintentos previstos y créditos, con el
   total frente al tope de 300.
5. Riesgos y qué hacemos si un clip deforma el edificio.
6. Como máximo cuatro preguntas que de verdad cambien el plan.
Terminá ahí y esperá mi aprobación.
```

## 3. Después de aprobar

Aprobá una etapa por vez. No pases a la 4 hasta que la interacción de la 2 te convenza:
cambiar el recorrido cuando los videos ya están pagos es lo que más caro sale.
