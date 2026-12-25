// Valores fijos de la app. Si quieres cambiar una regla (días de la
// mensualidad, cuándo avisar que vence, etc.), cámbiala aquí.

export const DIAS_MENSUALIDAD = 30;

// "Vence pronto" = le quedan de 0 a DIAS_AVISO días.
export const DIAS_AVISO = 7;

// El celular se convierte en correo: 987654321@usuarios.gymapp.local
export const DOMINIO_CORREO = 'usuarios.gymapp.local';

// Largo mínimo de la contraseña (el mismo que pide Supabase).
export const LARGO_MINIMO_CONTRASENA = 6;

// Texto que va delante del código dentro del QR de entrada.
export const PREFIJO_QR = 'gymapp:entrada:';

// Dirección de esta web; va en el mensaje de WhatsApp que invita a un cliente.
export const URL_APP = process.env.EXPO_PUBLIC_URL_APP ?? '';

// Datos de Supabase. Vienen de variables de entorno; vacíos si no están.
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

// Videos de ejercicios que sube el super admin. Si cambias esto, cambia también
// el bucket "videos" en la migración de Supabase.
export const TAMANO_MAXIMO_VIDEO_MB = 50;
export const TIPOS_VIDEO = ['video/mp4', 'video/webm', 'video/quicktime'];
