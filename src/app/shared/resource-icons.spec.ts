import {
  BookOpen,
  Cpu,
  FlaskConical,
  Laptop,
  LibraryBig,
  Microscope,
  Package,
  Pipette,
  Printer,
  TestTubes,
} from 'lucide-angular';
import { labIcon, resourceIcon } from './resource-icons';

describe('resource-icons', () => {
  it('elige el ícono del recurso por palabras clave, sin importar tildes ni mayúsculas', () => {
    expect(resourceIcon({ name: 'Microscopio Zeiss', resourceType: 'EQUIPO' })).toBe(Microscope);
    expect(resourceIcon({ name: 'Impresora 3D Ultimaker', resourceType: 'EQUIPO' })).toBe(Printer);
    expect(resourceIcon({ name: 'Notebook Lenovo', resourceType: 'EQUIPO' })).toBe(Laptop);
    expect(resourceIcon({ name: 'Micropipeta 100 µL', resourceType: 'EQUIPO' })).toBe(Pipette);
    expect(resourceIcon({ name: 'Gradilla de tubos', resourceType: 'INSUMO' })).toBe(TestTubes);
    expect(resourceIcon({ name: 'ÁCIDO CLORHÍDRICO', resourceType: 'INSUMO' })).toBe(FlaskConical);
  });

  it('también usa la categoría (p. ej. libros de biblioteca)', () => {
    expect(resourceIcon({ name: 'Cálculo de Stewart', categoryName: 'Libros', resourceType: 'EQUIPO' })).toBe(BookOpen);
  });

  it('sin coincidencias: chip para equipos y caja para insumos', () => {
    expect(resourceIcon({ name: 'Cosa rara', resourceType: 'EQUIPO' })).toBe(Cpu);
    expect(resourceIcon({ name: 'Cosa rara', resourceType: 'INSUMO' })).toBe(Package);
  });

  it('distingue bibliotecas y tipos de laboratorio; por defecto un matraz', () => {
    expect(labIcon({ name: 'Biblioteca Central' })).toBe(LibraryBig);
    expect(labIcon({ name: 'Laboratorio de Computación' })).toBe(Laptop);
    expect(labIcon({ name: 'Lab B204', location: 'Biología, piso 2' })).toBe(Microscope);
    expect(labIcon({ name: 'Laboratorio F401' })).toBe(FlaskConical);
  });
});
