# Pendientes de AquaCoop

Última actualización: 25 de diciembre de 2026. Al terminar uno, marcar su casilla.

## Se puede hacer ya

- [ ] **Pasar la página de inicio a los colores del tema.** `src/app/features/home/home.css` usa colores fijos, así que la página no cambia al elegir otro tema. Aprovechar para reducir ese archivo: pesa 6,09 kB y el aviso salta a los 4 kB.

## Espera una decisión nuestra

- [ ] **Decidir si se agregan las reglas para las IA.** Las 10 reglas y sus motivos están en [propuesta-reglas-ia.md](propuesta-reglas-ia.md).

## Espera al cliente

- [ ] **Elegir los temas definitivos.** Los actuales son de prueba: Light, Nord y Emerald (claros); Dracula, Night y Dim (oscuros). Quitar los que no se usen.
- [ ] **Corregir el contraste de los temas elegidos.** axe DevTools marcó incidencias en el login con algunos temas; falta anotar en cuáles. El mínimo es 4,5:1 y estas medidas del login no llegan:

  | Tema    | Color primario sobre el fondo | Texto del pie |
  | ------- | ----------------------------- | ------------- |
  | Emerald | 1,99                          | 3,47          |
  | Nord    | 3,50                          | 3,50          |
  | Dim     | Cumple                        | 3,88          |

- [ ] **Mejorar los títulos "Claros" y "Oscuros" del menú de temas.** Se ven tenues.
- [ ] **Repetir axe DevTools** en el login con cada tema elegido, y también con el menú de temas abierto.

## Espera a que existan otras pantallas

- [ ] **Colocar el menú completo de temas** (`<app-theme-picker variant="menu" />`) en las pantallas con sesión iniciada. El login se queda con el sol y la luna.
- [ ] **Crear la pantalla "Mi cuenta"** para cambiar la contraseña sin salir del sistema. Hasta entonces se usa "¿Olvidaste tu contraseña?". Va después del plan de autenticación.

## A revisión, cuando el proyecto avance

- [ ] **Decidir si se vuelven a encender los registros (`analytics`) de Supabase local.** Sirven para buscar errores de todos los servicios en un solo lugar, dentro de Studio. Están apagados en `supabase/config.jsonc` porque en Windows su contenedor `vector` no logra conectarse a Docker y se reinicia sin parar.
  - **Cuándo revisarlo:** cuando haya varias funciones o módulos y cueste encontrar un error con `docker logs`.
  - **Para encenderlos:** poner `enabled: true` en `analytics`, abrir el puerto 2375 en Docker Desktop y reiniciar Supabase. Ese puerto permite controlar Docker sin contraseña, así que conviene cerrarlo al terminar.
  - **Solo afecta a la computadora de desarrollo.** El proyecto de Supabase en internet tiene sus propios registros.
- [ ] **Revisar los datos que se guardan de cada persona del personal.** La tabla `profiles` solo tiene el nombre completo. Ver si hacen falta carnet, teléfono, o nombre y apellido por separado. Se pueden agregar después sin rehacer las tablas.
- [ ] **Confirmar los nombres de los roles** que verá el usuario: "Super administrador", "Administrador (Cajero)" y "Lector de medidores".
- [ ] **Decidir si se registra quién dio o quitó un permiso, y cuándo.** Hoy no se guarda. Haría falta una tabla de auditoría, que el diseño de autenticación deja para el futuro.
- [ ] **Decidir cómo escalar la gestión de usuarios.** Por ahora solo el super administrador, que es quien creó el sistema, invita, desactiva y ajusta permisos. Si la OTB necesita hacerlo por su cuenta, evaluar un rol de administrador de la OTB con permisos limitados.
