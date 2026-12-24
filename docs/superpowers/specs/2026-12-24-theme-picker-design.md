# Diseño: Selector de temas (ThemePicker) — AquaCoop

Fecha: 2026-12-24
Estado: aprobado para implementar con el plan

## 1. Intención

Los botones de sol y luna del login son solo visuales. Se extraen a un componente reutilizable que
cambia el tema de toda la aplicación y recuerda la elección.

## 2. Objetivos

- Componente `ThemePicker` (`<app-theme-picker />`) con dos variantes, elegidas por parámetro:
  - `toggle` (por defecto): botones de sol y luna. Es la que usa el login.
  - `menu`: menú con "Sistema", grupo de temas claros y grupo de temas oscuros. Es para las vistas
    con sesión iniciada.
- La elección se aplica a toda la app y se conserva al recargar, sin destello del tema equivocado.
- Agregar o quitar un tema requiere tocar solo la lista de temas y `styles.css`.

## 3. No-objetivos (por ahora)

- Guardar el tema por usuario o en el backend.
- Colocar la variante `menu` en una vista: se construye y se prueba, pero todavía no está definido
  dónde irá.
- La lista definitiva de temas: se decidirá en la etapa de UI/UX.

## 4. Anti-objetivos

- Que el componente dependa de la autenticación para decidir qué mostrar.
- Que dos selectores en pantalla muestren temas distintos.
- Que `light` o `dracula`, los temas a los que se llega desde el login, incumplan el contraste WCAG AA
  en esa pantalla. Los demás son de prueba y su contraste se resuelve en UI/UX.

## 5. Restricciones

- Reglas de `CLAUDE.md`: signals, `input()`, `inject()`, `@Service`, sin `standalone: true` ni
  `OnPush` explícito, AXE sin errores y WCAG AA.
- DaisyUI para la apariencia; Angular Aria + CDK para el comportamiento del menú. No se usan los
  mecanismos de apertura de DaisyUI (`dropdown`, `<details>`).
- `@angular/aria` y `@angular/cdk` se instalan como primer paso del plan. **Nada se instala ni se
  implementa hasta que el usuario autorice ejecutar el plan.**
- `styles.css` carga únicamente los componentes de DaisyUI listados en `include`; hay que sumar los
  que use el menú.

## 6. Enfoques considerados

| Enfoque | Ventaja | Desventaja |
|---|---|---|
| Solo CSS (`theme-controller`) | Sin TypeScript | No recuerda la elección ni sigue bien a "Sistema" |
| **Servicio + componente (propuesto)** | Un solo estado compartido, persistente y reutilizable | Algo más de código |

Para decidir la variante se descartó que el componente consulte la sesión: un parámetro de entrada
deja la decisión a cada pantalla.

## 7. Temas

| Grupo | Temas para las pruebas |
|---|---|
| Claros | `light`, `nord`, `emerald` |
| Oscuros | `dracula`, `night`, `dim` |

"Sistema" usa `light` si el equipo está en claro y `dracula` si está en oscuro.

## 8. Comportamiento

| Situación | Resultado |
|---|---|
| Primera visita, o valor guardado inválido | "Sistema" |
| Se elige un tema | Se aplica al momento y se recuerda |
| Se elige "Sistema" y el equipo cambia de modo | La app cambia al momento |
| Hay un tema fijo y el equipo cambia de modo | No cambia nada |
| Variante `toggle`, sin elección previa | Sigue al equipo: `light` o `dracula`, y resalta sol o luna |
| Variante `toggle`, se pulsa sol / luna | Fija `light` / `dracula`; deja de seguir al equipo |
| Variante `toggle` con otro tema activo (p. ej. Nord) | Resalta el botón de su grupo (sol) |
| El navegador bloquea `localStorage` | El tema cambia, pero no se recuerda |

El tema se comparte entre todas las personas que usen el mismo navegador: se ve el último elegido.

## 9. Piezas

- **Lista de temas** (`src/app/core/theme/themes.ts`): id, nombre visible y grupo de cada tema, y los
  tipos derivados.
- **`ThemeService`** (`src/app/core/theme/theme.service.ts`):
  - `preference`: signal con la elección (`system` o un tema).
  - `theme`: `computed` con el tema efectivo.
  - `setPreference()`: cambia la elección y la guarda.
  - Escucha `prefers-color-scheme` y escribe `data-theme` en `<html>`, para que rija en toda la
    página, incluido el panel del menú, que se dibuja fuera del componente.
- **`ThemePicker`** (`src/app/shared/components/theme-picker/`): recibe `variant`, lee el servicio y
  le comunica la elección. No guarda estado del tema.
- **Script en `index.html`**: aplica el tema guardado antes de que cargue Angular. Repite la clave de
  `localStorage` y la pareja `light` / `dracula`; un comentario en ambos lados debe indicarlo.
- **Login**: `<app-theme-picker />` (variante `toggle`) reemplaza el bloque `role="group"` del footer. El
  texto de copyright no se mueve.

## 10. Accesibilidad

- `toggle`: grupo con nombre "Tema visual"; cada botón con `aria-label` y `aria-pressed`.
- `menu`: botón con nombre accesible y estado abierto/cerrado; opciones agrupadas con título y la
  opción activa anunciada. Flechas para moverse, Enter para elegir, Escape para cerrar y devolver el
  foco al botón.
- La opción activa no se distingue solo por color.
- El aviso del login pasa de `text-info-content` a `text-base-content`: en `dracula` tenía un contraste
  de 1,62:1.

## 11. Pruebas

- Servicio: valor inicial, valor inválido, guardado, `localStorage` bloqueado, "Sistema" y cambio del
  modo del equipo.
- Componente: ambas variantes, opción resaltada y elección de un tema.
- Login: muestra el selector en su variante `toggle`. El test "keeps the visual buttons inert" deja de pulsar el botón de
  tema y conserva las comprobaciones de contraseña e inicio de sesión.

## 12. Orden de trabajo

1. Instalación de `@angular/aria` y `@angular/cdk`, lista de temas, `ThemeService` y script de
   `index.html`.
2. Variante `toggle` en el login.
3. Variante `menu`.

Detalle en `docs/superpowers/plans/2026-12-24-theme-picker.md`.

## 13. A cargo de quien implemente

- Nada que afecte al resultado: los detalles están en el plan. Ante una duda, preguntar al usuario.
