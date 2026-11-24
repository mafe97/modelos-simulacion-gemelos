// Equipo de Cuadriga. Los roles, las áreas, los datos y las frases son FICTICIOS: sirven para ambientar la sección «Acerca de».
export interface Avatar { piel: string; pelo: string; peinado: "corto" | "largo" | "gorra"; camisa: string; pantalon: string; zapatos: string; gafas?: boolean; fondo: string }
export interface Persona { id: string; nombre: string; rol: string; area: string; lema: string; sobre: string; habilidades: [string, number][]; datos: [string, string][]; avatar: Avatar }

export const EQUIPO: Persona[] = [
  {
    id: "miguel", nombre: "Miguel", rol: "Líder de modelado y simulación", area: "Motor del gemelo",
    lema: "«Si no se puede simular, no se entiende.»",
    sobre: "Diseña el motor que reproduce la jornada de las cuadrillas y valida que sus resultados se parezcan a los datos de 2026.",
    habilidades: [["Simulación de eventos", 5], ["Estadística", 4], ["TypeScript", 4]],
    datos: [["Nivel", "Nv. 42"], ["Misión actual", "Calibrar el despacho"], ["Sala favorita", "Laboratorio de reglas"]],
    avatar: { piel: "#E8B58C", pelo: "#3B2A1E", peinado: "corto", camisa: "#2F7BD8", pantalon: "#2B3A55", zapatos: "#1B1B1F", fondo: "#CFE3FA" },
  },
  {
    id: "miller", nombre: "Miller", rol: "Ingeniero de datos y plataforma", area: "Datos y base de datos",
    lema: "«Un dato limpio vale por diez gráficos.»",
    sobre: "Cuida la base de datos, la sincronización de la copia del gemelo y los contenedores donde corre todo el sistema.",
    habilidades: [["PostgreSQL", 5], ["Docker", 4], ["Calidad de datos", 5]],
    datos: [["Nivel", "Nv. 37"], ["Misión actual", "Sincronizar sin perder OT"], ["Sala favorita", "Sala de servidores"]],
    avatar: { piel: "#B9835B", pelo: "#15110E", peinado: "gorra", camisa: "#2E9E5B", pantalon: "#4A4A52", zapatos: "#E8E6E0", gafas: true, fondo: "#D5F0E0" },
  },
  {
    id: "maria", nombre: "María", rol: "Diseño de producto y experiencia", area: "Interfaz y ciudad en vivo",
    lema: "«Que la operación se vea, y se vea bonita.»",
    sobre: "Convierte los resultados del motor en pantallas claras: el tablero de decisión, la guía y la ciudad isométrica.",
    habilidades: [["Diseño de interfaces", 5], ["Visualización", 5], ["Accesibilidad", 4]],
    datos: [["Nivel", "Nv. 40"], ["Misión actual", "Pulir la Ciudad en vivo"], ["Sala favorita", "Terraza de la ciudad"]],
    avatar: { piel: "#F1C9A5", pelo: "#7A3B1D", peinado: "largo", camisa: "#E07B24", pantalon: "#8A5CD6", zapatos: "#2B2B30", fondo: "#FBE0C8" },
  },
];

/* Rectángulos [x, y, ancho, alto, color] de un muñeco de 20 × 34 casillas, de frente. Pura función: se prueba sin React. */
export function avatarRects(a: Avatar): [number, number, number, number, string][] {
  const o = "#1D1A22", sombra = "#00000022", r: [number, number, number, number, string][] = [];
  const P = (x: number, y: number, w: number, h: number, c: string) => r.push([x, y, w, h, c]);
  P(4, 33, 12, 1, "#0000001f");                                                // sombra en el suelo
  P(5, 22, 4, 9, a.pantalon); P(10, 22, 4, 9, a.pantalon); P(9, 22, 1, 6, sombra);  // piernas
  P(4, 31, 5, 2, a.zapatos); P(10, 31, 5, 2, a.zapatos);                          // zapatos
  if (a.peinado === "largo") P(4, 4, 11, 9, a.pelo);                             // pelo largo por detrás
  P(4, 11, 11, 11, a.camisa); P(10, 11, 5, 11, sombra);                           // torso
  P(2, 12, 2, 8, a.camisa); P(15, 12, 2, 8, a.camisa); P(2, 20, 2, 2, a.piel); P(15, 20, 2, 2, a.piel);  // brazos y manos
  P(8, 10, 3, 2, a.piel);                                                        // cuello
  P(5, 2, 9, 9, a.piel);                                                         // cabeza
  P(7, 6, 2, 2, o); P(11, 6, 2, 2, o); P(9, 9, 2, 1, "#00000055");              // ojos y boca
  if (a.gafas) { P(6, 5, 4, 1, o); P(10, 5, 4, 1, o); P(6, 8, 4, 1, o); P(10, 8, 4, 1, o); P(6, 5, 1, 4, o); P(13, 5, 1, 4, o); P(9, 5, 2, 1, o) }
  if (a.peinado === "gorra") { P(5, 1, 10, 3, a.camisa); P(5, 4, 10, 1, o); P(12, 3, 5, 2, a.camisa) }
  else { P(5, 1, 9, 3, a.pelo); P(4, 3, 2, a.peinado === "largo" ? 10 : 4, a.pelo); P(13, 3, 2, a.peinado === "largo" ? 10 : 4, a.pelo) }
  return r;
}
