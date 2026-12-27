---
name: "PerspectivePro — Sistema de diseño"
description: "Lámina de arquitectura sobria: grilla visible de 12 columnas, líneas finas de 1 px, cotas técnicas y tipografía Archivo + IBM Plex Mono."
---

# PerspectivePro — Sistema de diseño (nombre provisorio)

## Overview

La web se lee como una lámina de arquitectura bien compuesta: grilla visible, líneas finas,
cotas, cajetín. Las imágenes de obra son las protagonistas. La interfaz es sobria.

## Color
- Papel (fondo): #EFEDE8
- Tinta (texto y líneas): #17191A
- Hormigón (texto secundario): #6B6A65
- Línea fina: #C9C6BE
- Acento único, rojo de corrección: #B5472F (solo acciones y marcas de cota)
- Secciones oscuras para video: #17191A con texto #EFEDE8

```yaml
colors:
  paper: "#EFEDE8"
  ink: "#17191A"
  concrete: "#6B6A65"
  hairline: "#C9C6BE"
  accent: "#B5472F"
  on-accent: "#FFFFFF"
  light:
    primary: "#17191A"
    on-primary: "#EFEDE8"
    surface: "#EFEDE8"
    on-surface: "#17191A"
    surface-variant: "#E5E2DB"
    on-surface-variant: "#666561"
    outline: "#C9C6BE"
  dark:
    primary: "#EFEDE8"
    on-primary: "#17191A"
    surface: "#17191A"
    on-surface: "#EFEDE8"
    surface-variant: "#232527"
    on-surface-variant: "#C9C6BE"
    outline: "#3A3C3E"
```

## Tipografía
- Títulos: Archivo, peso 500-600, ancho expandido, interletrado ajustado
- Texto: Archivo 400, 16-18 px, líneas de 70 caracteres como máximo
- Datos, cotas y rótulos: IBM Plex Mono 14 px (mínimo de toda la web)

Icons: Inline SVG (líneas técnicas de 1 px; sin fuentes de íconos ni emojis)

```yaml
typography:
  display-lg:
    fontFamily: "Archivo"
    fontSize: 48px
    fontWeight: 600
    lineHeight: 52px
    letterSpacing: -1.2px
  display-lg-mobile:
    fontFamily: "Archivo"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.8px
  headline-lg:
    fontFamily: "Archivo"
    fontSize: 36px
    fontWeight: 500
    lineHeight: 42px
    letterSpacing: -0.8px
  headline-lg-mobile:
    fontFamily: "Archivo"
    fontSize: 26px
    fontWeight: 500
    lineHeight: 32px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Archivo"
    fontSize: 24px
    fontWeight: 500
    lineHeight: 30px
    letterSpacing: -0.4px
  title-md:
    fontFamily: "Archivo"
    fontSize: 18px
    fontWeight: 500
    lineHeight: 24px
    letterSpacing: -0.2px
  body-lg:
    fontFamily: "Archivo"
    fontSize: 18px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  body-md:
    fontFamily: "Archivo"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  mono-md:
    fontFamily: "IBM Plex Mono"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "IBM Plex Mono"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0.4px
  label-md:
    fontFamily: "IBM Plex Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.4px
```

## Grilla y forma
- 12 columnas, márgenes amplios, composición asimétrica, alineado a la izquierda
- Separar con líneas de 1 px, no con tarjetas
- Radio 0. Sin sombras. Sin degradados.
- Botones rectangulares: relleno tinta o borde de 1 px

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 64px
  page-margin: 48px
```

```yaml
rounded:
  none: 0px
  DEFAULT: 0px
```

## Elevation & Depth
Sin elevación ni sombras. La jerarquía se resuelve exclusivamente mediante escala tipográfica, proporción de grilla de 12 columnas, espacio en blanco y líneas divisorias continuas de 1 px (`#C9C6BE` o `#17191A`).

## Imagen
- Renders a sangre o en marcos rectos, con rótulo: proyecto, vista, escala, estado
- Todo material de ejemplo lleva el rótulo "Proyecto de demostración"
- Al pie de cada render: "Imagen ilustrativa"

## Movimiento
- Solo cortinas lineales y comparador deslizante. Nada de rebotes ni parallax decorativo.
- Excepción única: el recorrido de inicio, donde el scroll mueve la cámara por el edificio.
  El movimiento sigue al scroll con una inercia breve, es reversible y no rebota. Con "reducir movimiento"
  activado se reemplaza por imágenes fijas.
- En `/modelo` el visitante elige espacios, no mueve la cámara: siempre queda una foto fija.
  Del edificio al corte de un piso y del corte al living se viaja con un video corto, también en el inicio.
  Si no hay viaje, fundido de 300 ms; con "reducir movimiento", cambio directo.
  El video de cada espacio arranca solo cuando se pide.
- Pisos y unidades se resaltan en blanco sobre la imagen, nunca en ladrillo.

```yaml
motion:
  curtain-linear:
    duration: 240ms
    delay: 0ms
    timingFunction: linear
  slider-drag:
    duration: 0ms
    delay: 0ms
    timingFunction: linear
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
```

## Voice & Content Strategy
Español rioplatense usando "vos". Tono técnico, directo y sobrio, sin adjetivos grandilocuentes ni promesas vacías. Acciones en infinitivo o imperativo directo ("Pedir presupuesto", "Quiero esto para mi proyecto").

## Prohibido
Degradados violeta o azul, glassmorphism, blobs, tres tarjetas con íconos, emojis,
botones en píldora, hero centrado genérico, logos de clientes, testimonios o cifras
inventadas, fotos de stock, la palabra "IA" en titulares.

## Componentes
Stitch no exportó la carpeta `components/`. Los componentes se extraen de `contexto/stitch/*/code.html`.
