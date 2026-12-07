export type Lang = "en" | "es";
export const LANGS: Lang[] = ["en", "es"];

const en = {
  appName: "B12 Safety",
  tagline: "Weekly toolbox talks",
  talkLibrary: "Talk library",
  talks: "talks",
  keyPoints: "Key points",
  script: "Script",
  quiz: "Quiz",
  correct: "Correct answer",
  calOsha: "Cal/OSHA reference",
  needsReview: "Needs review",
  reviewNotes: "To check before rollout",
  back: "Back",
  video: "Video",
  videoPending: "Video not uploaded yet",
  setup: "Setup",
  phase1Note: "Phase 1 preview: content + database. Login and sign-off come in Phase 2.",
  language: "Español",
};
const es: typeof en = {
  appName: "B12 Seguridad",
  tagline: "Pláticas de seguridad semanales",
  talkLibrary: "Biblioteca de pláticas",
  talks: "pláticas",
  keyPoints: "Puntos clave",
  script: "Guion",
  quiz: "Preguntas",
  correct: "Respuesta correcta",
  calOsha: "Referencia Cal/OSHA",
  needsReview: "Por revisar",
  reviewNotes: "Revisar antes de usar",
  back: "Regresar",
  video: "Video",
  videoPending: "Video todavía no disponible",
  setup: "Configuración",
  phase1Note: "Vista previa Fase 1: contenido + base de datos. Inicio de sesión y firmas en la Fase 2.",
  language: "English",
};
export const DICT: Record<Lang, typeof en> = { en, es };
export type Dict = typeof en;

export const CATEGORY_ES: Record<string, string> = {
  Program: "Programa", PPE: "Equipo de protección", Falls: "Caídas", Access: "Acceso", Tools: "Herramientas",
  Electrical: "Electricidad", Health: "Salud", Heat: "Calor", Fire: "Incendios", Emergency: "Emergencias",
  Equipment: "Equipo", "Material Handling": "Manejo de materiales", Environment: "Entorno", Wellness: "Bienestar", Culture: "Cultura",
};
export const categoryLabel = (c: string, lang: Lang) => (lang === "es" ? CATEGORY_ES[c] ?? c : c);
