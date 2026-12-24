# Pendientes de AquaCoop

Última actualización: 24 de diciembre de 2026. Al terminar uno, marcar su casilla.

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
