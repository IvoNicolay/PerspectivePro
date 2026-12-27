// Recorta las ilustraciones de Stitch para dejar afuera los carteles de planta baja.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
await mkdir('src/imagenes', { recursive: true });
const S = 'contexto/stitch/inicio/images/';
await sharp(S + 'image_5.png').extract({ left: 0, top: 0, width: 896, height: 872 }).toFile('src/imagenes/esquina-cordon.png');
await sharp(S + 'image_6.png').toFile('src/imagenes/casas-carrasco.png');
