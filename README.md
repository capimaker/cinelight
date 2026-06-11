# CineLight 🎬

**by Carlos Ramos**

Herramienta web de planificación de tomas en 3D para cineastas (estilo Cine Tracer), construida con Three.js puro (sin build, módulos ES + CDN).

## Ejecutar

Sirve la carpeta con cualquier servidor estático:

```bash
npx serve -l 5184 .
# o
python3 -m http.server 5184
```

Abre `http://localhost:5184`.

## Funciones

- **Entornos** (selector arriba a la izquierda): Estudio, Ciudad nocturna, Parque, Bosque y Playa. Cada uno cambia cielo, niebla, luz ambiente, paisaje (edificios con ventanas, bosque denso, mar y palmeras) y la **textura procedural del suelo** (hormigón de plató, asfalto, hierba, arena). Se guarda con el set.
- **Biblioteca drag & drop** (panel izquierdo): arrastra al set o doble clic para añadir.
  - **Cámaras reales**: RED Komodo-X, ARRI Alexa 35, Blackmagic PYXIS 6K y 12K, cada una con su cuerpo, placa de marca y sensor por defecto. Objetivo (12–135 mm), sensor (FF / Super 35 / M4/3), altura y tilt. Vista previa en vivo (PiP) abajo a la derecha.
  - **Aputure**: LS 1200d Pro, LS 600d Pro, LS 300x, Nova P300c, COB con Light Dome, COB con Lantern 90, Spotlight Max y MC Pro.
  - **amaran**: COB 200x S, tubo T4c y panel flexible F22c.
  - **Luces clásicas**: Fresnel tungsteno, softbox, tubo LED, china ball, PAR, sol/HMI y práctica. Intensidad, temperatura de color (Kelvin), color manual, ángulo y penumbra del haz. Todas proyectan sombras (excepto las de área, limitación de Three.js).
  - **Control de luz / grip**: bandera negra, floppy 4×4, marco de difusión 4×4, butterfly 6×6, reflector 5-en-1 y poly bounce (los rebotes llevan una luz de área tenue editable para simular el rebote), C-stand y sacos de arena.
  - **Set de rodaje**: silla de director, video village, dolly con vías y pértiga de sonido.
  - **Personajes**: maniquíes de color, de pie y sentados.
  - **Decorado**: paredes, puerta, ventana, columna, farola (con luz real), banco y coche.
  - **Atrezo**: mesa, silla, sofá, cama, estantería, alfombra, TV, apple box y planta.
- **Transformación**: W mover · E rotar · R escalar · Supr eliminar · Ctrl/Cmd+D duplicar · Esc deseleccionar.
- **Tomas**: con una cámara activa, «📸 Capturar toma» guarda un fotograma + posición/óptica en la barra inferior; clic en la miniatura restaura la cámara.
- **Guardar / Exportar / Importar**: persistencia en localStorage y archivos JSON del set.

## Modelos 3D reales (.glb)

Dos formas de usar modelos descargados (Sketchfab, CGTrader, Poly Haven...):

1. **Arrastra un archivo `.glb`** desde el escritorio directamente al visor: se importa, se escala y se coloca donde lo sueltes. (Usa .glb autocontenido; los importados así no se restauran al recargar — vuelve a arrastrarlos.)
2. **Cuerpos de cámara reales**: guarda el modelo como `models/cam-komodo.glb`, `models/cam-alexa.glb`, `models/cam-pyxis6.glb` o `models/cam-pyxis12.glb` y al recargar ese modelo sustituirá automáticamente el cuerpo procedural sobre el trípode (la óptica virtual y el PiP no cambian).

Los modelos de RED/ARRI/Blackmagic de Sketchfab requieren cuenta para descargar (login), así que hay que bajarlos a mano; exporta/convierte a `.glb` si vienen en otro formato. Incluida de serie: la cámara réflex CC0 de [Poly Haven](https://polyhaven.com/a/Camera_01) en `models/camera_01/`, disponible en Atrezo.

## Estructura

- `index.html` — layout e interfaz (barra superior, biblioteca, visor, propiedades, tomas)
- `js/catalog.js` — catálogo de assets, objetivos y sensores
- `js/assets.js` — fábrica de objetos 3D (luces, personajes, decorado, atrezo, cámara)
- `js/app.js` — escena, drag & drop, selección, propiedades, PiP, tomas, guardado
# cinelight
