# Propuesta de reglas para las IA

**Estado:** en evaluación desde el 24 de diciembre de 2026. Ninguna IA recibe estas reglas de forma automática mientras estén solo en este archivo.

Si se aprueban, irían en `AGENTS.md`, `CLAUDE.md` y `.gemini/GEMINI.md`. Se pueden aprobar todas o solo algunas.

## Reglas para evaluar

Salen de lo que hubo que corregir al hacer el selector de temas.

| #   | Regla                                                                                  | Por qué se propone                                               | Decisión |
| --- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | -------- |
| 1   | El HTML va en su propio archivo, salvo componentes de hasta 5 líneas                   | El HTML del selector quedó dentro del `.ts` y hubo que separarlo |          |
| 2   | Primero daisyUI, luego Tailwind y al final CSS propio, explicando el motivo en el chat | Un `login.css` anterior pasó de 4 kB                             |          |
| 3   | Los colores salen siempre del tema                                                     | La página de inicio usa colores fijos y no cambia de tema        |          |
| 4   | No crear clases que ya existen                                                         | Evita CSS repetido                                               |          |
| 5   | Revisar que el componente de daisyUI esté cargado en `src/styles.css`                  | Si no está en `include`, sale sin estilo                         |          |
| 6   | No subir los límites de tamaño de `angular.json`                                       | Ocultaría el aviso sin resolver el problema                      |          |
| 7   | Cada componente va en su carpeta, y las piezas internas dentro de la de su padre       | El selector llegó a tener 9 archivos en una sola carpeta         |          |
| 8   | Lo pesado que no siempre se muestra se carga aparte con `@defer`                       | El menú subió el login de 2,6 a 22,5 kB                          |          |
| 9   | No repetir valores; si es inevitable, un test vigila que coincidan                     | La clave y los temas están en `index.html` y en `themes.ts`      |          |
| 10  | Seguir la estructura del proyecto y avisar antes de salirse de ella                    | Se tomaron decisiones de estructura sin avisar                   |          |

## Texto para copiar

Está en inglés, como el resto de esos archivos.

### Regla 1: reemplaza una línea

En la sección `Components`, quitar esta línea, porque dice lo contrario:

```markdown
- Prefer inline templates for small components
```

Y poner en su lugar:

```markdown
- Put templates in a separate `.html` file. Inline templates only for components of up to 5 lines of HTML
```

### Reglas 2 a 10: van al final del archivo

```markdown
## Styling

- Reuse before creating. Use the first option that solves the need:
  1. A daisyUI component (`btn`, `card`, `menu`...) with its modifiers
  2. Tailwind utilities in the template (`flex`, `gap-2`, `rounded-box`...)
  3. Custom CSS, only if the other two are not enough. Keep it minimal and tell the user in your reply what was missing and why. Do NOT write that explanation as comments in the CSS
- Colors must come from theme tokens (`bg-base-100`, `text-base-content`, `var(--color-base-100)`). Do NOT use `#hex`, `rgb()` or fixed palettes like `bg-blue-500`
- Do NOT create classes that duplicate existing ones, or use `@apply` to rename utilities
- Before using a daisyUI component, check that it is in the `include` list of `src/styles.css`
- Do NOT raise the style budgets in `angular.json`

## Component Structure

- Give each component its own folder with its `.ts`, `.html` and `.spec.ts`. Nest internal components inside their parent's folder
- Load heavy, conditionally shown UI with `@defer`. Compare the bundle size in `ng build` before and after
- Do NOT duplicate values across files. If it is unavoidable, add a test that fails when they differ

## Working Agreement

- Follow the existing project structure. If you deviate from it, say so and explain why before writing the code
```
