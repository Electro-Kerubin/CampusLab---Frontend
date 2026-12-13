import {
  LucideIconData,
  Atom,
  BookOpen,
  Cable,
  Calculator,
  Camera,
  Cpu,
  Dna,
  Drill,
  FlaskConical,
  Headphones,
  Laptop,
  LibraryBig,
  Magnet,
  Microchip,
  Microscope,
  Monitor,
  Package,
  Pipette,
  Printer,
  Projector,
  Router,
  Scale,
  Server,
  Syringe,
  Tablet,
  TestTube,
  TestTubes,
  Thermometer,
  Video,
  Wrench,
} from 'lucide-angular';
import { ResourceType } from '../models';

/**
 * Íconos de laboratorio y biblioteca. Usa Lucide (https://lucide.dev, licencia ISC, de código abierto), la librería
 * de íconos que ya tiene el proyecto. El ícono se deduce del nombre (y la categoría) por palabras clave: así no hay
 * que guardar nada en el backend. La primera regla que calza gana, por eso las más específicas van primero.
 */
type Rule = readonly [keywords: readonly string[], icon: LucideIconData];

const RESOURCE_RULES: readonly Rule[] = [
  [['libro', 'book', 'revista', 'diccionario', 'manual', 'enciclopedia', 'tesis'], BookOpen],
  [['microscopio', 'lupa estereo'], Microscope],
  [['impresora', 'printer', 'plotter'], Printer],
  [['proyector', 'datashow'], Projector],
  [['notebook', 'laptop', 'portatil', 'computador', 'pc ', 'macbook'], Laptop],
  [['tablet', 'ipad'], Tablet],
  [['monitor', 'pantalla', 'televisor'], Monitor],
  [['camara', 'camera'], Camera],
  [['video', 'filmadora'], Video],
  [['audifono', 'headset', 'microfono'], Headphones],
  [['servidor', 'server', 'rack'], Server],
  [['router', 'switch', 'access point', 'wifi'], Router],
  [['arduino', 'raspberry', 'microcontrolador', 'sensor', 'protoboard', 'esp32'], Microchip],
  [['cable', 'hdmi', 'usb', 'adaptador'], Cable],
  [['calculadora'], Calculator],
  [['balanza', 'bascula', 'pesa'], Scale],
  [['termometro', 'incubadora', 'estufa'], Thermometer],
  [['pipeta', 'micropipeta', 'gotario'], Pipette],
  [['jeringa', 'aguja'], Syringe],
  [['gradilla', 'tubos'], TestTubes],
  [['tubo', 'ensayo', 'probeta'], TestTube],
  [['matraz', 'vaso precipitado', 'reactivo', 'acido', 'quimic', 'solvente', 'alcohol'], FlaskConical],
  [['adn', 'dna', 'pcr', 'centrifuga', 'biolog'], Dna],
  [['iman', 'electroiman'], Magnet],
  [['fisica', 'atomo', 'particula'], Atom],
  [['taladro', 'drill', 'fresadora'], Drill],
  [['herramienta', 'llave', 'destornillador', 'alicate', 'soldador'], Wrench],
];

const LAB_RULES: readonly Rule[] = [
  [['biblioteca', 'library', 'sala de lectura', 'hemeroteca'], LibraryBig],
  [['computacion', 'informatica', 'redes', 'software', 'programacion'], Laptop],
  [['electronica', 'robotica', 'iot'], Microchip],
  [['fisica'], Atom],
  [['biolog', 'microbiolog', 'genetica'], Microscope],
  [['quimic'], FlaskConical],
  [['taller', 'mecanica', 'fabricacion', 'maker'], Wrench],
  [['audiovisual', 'multimedia', 'estudio de grabacion'], Video],
];

/** Minúsculas, sin tildes ni signos, para que "Química," y "quimica" calcen igual. */
const normalize = (text: string | null | undefined) =>
  ` ${(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')} `;

/** La palabra clave debe empezar una palabra: "quimic" calza con "química", pero "book" no con "notebook". */
function match(rules: readonly Rule[], text: string): LucideIconData | null {
  return rules.find(([keywords]) => keywords.some((k) => text.includes(` ${k}`)))?.[1] ?? null;
}

/** Ícono de un equipo o insumo. Si nada calza: chip para equipos y caja para insumos. */
export function resourceIcon(resource: {
  name: string;
  categoryName?: string | null;
  resourceType: ResourceType;
}): LucideIconData {
  const text = normalize(`${resource.name} ${resource.categoryName ?? ''}`);
  return match(RESOURCE_RULES, text) ?? (resource.resourceType === 'INSUMO' ? Package : Cpu);
}

/** Ícono de un laboratorio (o biblioteca) según su nombre y ubicación. Por defecto, un matraz. */
export function labIcon(lab: { name: string; location?: string | null }): LucideIconData {
  return match(LAB_RULES, normalize(`${lab.name} ${lab.location ?? ''}`)) ?? FlaskConical;
}
