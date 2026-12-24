# Selector de temas (ThemePicker) — Plan de implementación

> **Para quien ejecute este plan (cualquier motor de IA o persona):** leer antes el diseño enlazado en "Spec" y `AGENTS.md`. Hacer las tareas en orden, un paso a la vez, marcando cada casilla (`- [ ]` → `- [x]`). Al terminar cada tarea, mostrar el resultado al usuario y esperar su visto bueno; no seguir si algún test o el build falla. Si algo no coincide con el plan, detenerse y preguntar al usuario. Si el entorno tiene las skills de superpowers, usar `superpowers:executing-plans`; no son obligatorias.

**Goal:** Un componente `<app-theme-picker />` con forma `toggle` (sol y luna, en el login) y forma `menu` (menú de temas), que cambia el tema de la app y recuerda la elección.

**Architecture:** `ThemeService` guarda la elección, calcula el tema efectivo y escribe `data-theme` en `<html>`. `ThemePicker` solo muestra opciones y avisa al servicio. El menú de la forma `menu` es un componente interno, `ThemeMenu`.

**Tech Stack:** Angular 22, daisyUI 5, Tailwind 4, `@angular/aria` y `@angular/cdk` 22.3, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-24-theme-picker-design.md`

## Global Constraints

- Ejecutar solo cuando el usuario lo pida; esa petición autoriza instalar los dos paquetes de la Task 1 y hacer los commits locales. No hacer push ni merge.
- Trabajar en una rama nueva, `feat/theme-picker`, no en `master`.
- Reglas de `CLAUDE.md`: signals, `input()`, `inject()`, `@Service`, control flow nativo, sin `standalone: true` ni `OnPush` explícito, sin `CommonModule`.
- Temas claros: `light`, `nord`, `emerald`. Oscuros: `dracula`, `night`, `dim`.
- "Sistema" usa `light` o `dracula`. Clave de `localStorage`: `aquacoop-theme`.
- Textos de interfaz en español. DaisyUI solo da la apariencia: no usar `dropdown` ni `<details>`.
- WCAG AA: contraste mínimo 4,5:1 en texto. **Excepciones aceptadas por el usuario:** las de "Pendiente para UI/UX", al final. No corregirlas en este plan.
- El código que aparece aquí en bloques completos se copia tal cual. Los nombres de tests en español son los que deben llevar.
- Las comprobaciones en el navegador (y AXE, con la extensión axe DevTools) las hace el usuario: pedírselas con la URL y los pasos. No instalar herramientas para eso.
- No instalar más paquetes que los dos de la Task 1. `npm` puede avisar de scripts de instalación bloqueados: ignorarlo, no aprobarlos.

## Reglas de estilos

Reutilizar antes de crear. Para cada necesidad visual, usar la primera opción que la resuelva:

1. **Componente de daisyUI** (`btn`, `menu`, `card`…) con sus modificadores.
2. **Utilidades de Tailwind** en la plantilla (`flex`, `gap-2`, `rounded-box`, `shadow-lg`…).
3. **CSS propio**, solo si las dos anteriores no alcanzan. Se permite, pero hay que explicar al usuario qué faltaba y por qué.

- Los colores salen siempre de los tokens del tema (`bg-base-100`, `text-base-content`, `btn-primary`; en CSS, `var(--color-base-100)`). Nada de `#hex`, `rgb()` ni paletas fijas como `bg-blue-500`: no cambiarían con el tema.
- No crear clases que repitan algo existente (`.boton`, `.tarjeta`) ni usar `@apply` para renombrar utilidades.
- Antes de escribir una clase de daisyUI, comprobar que existe en `.agents/skills/daisyui/components/` y que su componente está en el `include` de `src/styles.css`.
- **En este plan no hace falta CSS propio:** `ThemePicker` y `ThemeMenu` no llevan archivo `.css` ni `styles`. El único CSS que cambia es la configuración de daisyUI en `src/styles.css`.
- Límite de Angular por componente: aviso a los 4 kB y error a los 8 kB. No subirlo en `angular.json`.

**Comprobación después del commit de cada tarea:** `git diff --stat master...HEAD -- "*.css" angular.json` muestra solo `src/styles.css`, y `npx ng build` no da avisos de tamaño nuevos (el de `home.css` ya existía).

## Skills del proyecto

Están en `.agents/skills/`. Si el motor no carga skills, abrir estos archivos como documentación, antes de escribir el código de cada tarea. En la Task 1 leer también los dos `SKILL.md` principales.

| Tarea | `angular-developer/references/` | `daisyui/` |
|---|---|---|
| Task 1 | `creating-services.md`, `testing-fundamentals.md` | `config/SKILL.md` |
| Task 2 | `components.md`, `inputs.md` | `usage/SKILL.md`, `colors/SKILL.md`, `components/button.md` |
| Task 3 | `angular-aria.md` (sección 3, "Combobox, Select, and Multiselect") | `components/menu.md` |

**Si hay contradicción, manda este orden:** este plan, `AGENTS.md`, las skills. En concreto, no usar `theme-controller` ni `dropdown` de daisyUI aunque la skill los sugiera: el tema lo maneja `ThemeService` y el menú, Angular Aria + CDK.

## Review Focus

1. **Valor guardado que ya no existe** (un tema retirado tras UI/UX) → vuelve a "Sistema". Task 1.
2. **`localStorage` bloqueado** → la app arranca y el tema cambia, sin errores. Task 1.
3. **El equipo pasa a oscuro con la app abierta** → cambia solo si la elección es "Sistema". Task 1.
4. **Volver al login con Nord activo** → sigue en Nord y resalta el sol. Task 2.
5. **Elegir en el menú el tema que ya está activo** → se cierra y no cambia nada. Task 3.

## Estructura de archivos

| Archivo | Responsabilidad |
|---|---|
| `src/app/core/theme/themes.ts` | Lista de temas, tipos y clave de guardado |
| `src/app/core/theme/theme.service.ts` | Elección, tema efectivo, guardado y `data-theme` |
| `src/app/shared/components/theme-picker/theme-picker.ts` | Parámetro `variant` y forma `toggle` |
| `src/app/shared/components/theme-picker/theme-menu.ts` | Menú de la forma `menu` |
| `src/index.html`, `src/styles.css`, `src/app/app.ts`, `login.*` | Cambios puntuales |

## Preparación

- [x] `git status --short` no muestra nada y `git log --oneline` incluye `cdeda14 fix(login): center the form within the panel`. Si falta, detenerse: el repositorio no está actualizado.
- [x] `git switch -c feat/theme-picker`
- [x] `npm ci`
- [x] `npx ng test --watch=false` → 24 tests pasan y 3 quedan en "todo". Es la base antes de los cambios.

Al marcar casillas cambia este archivo: incluirlo en el commit de cada tarea.

---

### Task 1: Paquetes, lista de temas y ThemeService

**Files:**
- Modify: `package.json`, `package-lock.json`, `src/styles.css`, `src/index.html`, `src/app/app.ts`
- Create: `src/app/core/theme/themes.ts`, `src/app/core/theme/theme.service.ts`
- Test: `src/app/core/theme/theme.service.spec.ts`

**Interfaces — Produces:** lo exportado por los dos archivos del Step 4.

- [x] **Step 1: Instalar los paquetes**

Run: `npm install @angular/aria@^22.3.5 @angular/cdk@^22.3.5`
Expected: ambos en `dependencies`; `npx ng test --watch=false` sigue pasando.

- [x] **Step 2: Escribir los tests del servicio**

Preparación, igual en `theme-picker.spec.ts` y `theme-menu.spec.ts`:

- `dark$ = new BehaviorSubject<BreakpointState>({ matches: false, breakpoints: {} })`, nuevo en cada test (el tipo explícito es necesario; `BreakpointState` viene de `@angular/cdk/layout`), y el proveedor `{ provide: BreakpointObserver, useValue: { observe: () => dark$ } }` (`@angular/cdk/layout`).
- `const storage = document.defaultView!.localStorage`, con `storage.clear()` antes de cada test. No usar el `localStorage` global: en Node puede ser otro distinto.
- `html` es `document.documentElement`; llamar a `TestBed.tick()` antes de leer su `data-theme`.
- Un "servicio nuevo" se obtiene con `TestBed.resetTestingModule()`, configurando de nuevo el proveedor e inyectando otra vez.
- Para simular el bloqueo: `vi.spyOn(Object.getPrototypeOf(storage), 'getItem')` y `'setItem'` con una implementación que lanza un error; `vi.restoreAllMocks()` después de cada test.

| Test | Comprobación |
|---|---|
| usa Sistema en la primera visita | `preference()` es `'system'`, `theme()` es `'light'`; `data-theme="light"` en `html` |
| usa dracula si el equipo está en oscuro | `matches: true` → `theme()` es `'dracula'`, `group()` es `'dark'` |
| sigue al equipo mientras está en Sistema | `dark$.next({ matches: true, … })` → `theme()` pasa a `'dracula'` |
| un tema fijo ignora al equipo | `setPreference('nord')` y luego `dark$` en oscuro → sigue `'nord'` |
| guarda y recupera la elección | `setPreference('night')` → `storage.getItem('aquacoop-theme')` es `'night'`; un servicio nuevo arranca en `'night'` |
| descarta un valor desconocido | guardado `'retro'` → `preference()` es `'system'` |
| funciona con localStorage bloqueado | `getItem` y `setItem` lanzan → no hay error y `setPreference('dim')` deja `theme()` en `'dim'` |

- [x] **Step 3: Verificar que fallan**

Run: `npx ng test --watch=false --include='**/theme.service.spec.ts'`
Expected: FAIL, no existe `theme.service`.

- [x] **Step 4: Implementar `themes.ts` y `ThemeService`**

`src/app/core/theme/themes.ts`:

```ts
export type ThemeGroup = 'light' | 'dark';

export const THEMES = [
  { id: 'light', label: 'Light', group: 'light' },
  { id: 'nord', label: 'Nord', group: 'light' },
  { id: 'emerald', label: 'Emerald', group: 'light' },
  { id: 'dracula', label: 'Dracula', group: 'dark' },
  { id: 'night', label: 'Night', group: 'dark' },
  { id: 'dim', label: 'Dim', group: 'dark' },
] as const satisfies readonly { id: string; label: string; group: ThemeGroup }[];

export type ThemeId = (typeof THEMES)[number]['id'];
export type ThemePreference = ThemeId | 'system';

// El script de src/index.html repite estos dos valores: cambiarlos en ambos lados.
export const SYSTEM_THEMES: Record<ThemeGroup, ThemeId> = { light: 'light', dark: 'dracula' };
export const THEME_STORAGE_KEY = 'aquacoop-theme';

export const isThemePreference = (value: string | null): value is ThemePreference =>
  value === 'system' || THEMES.some((theme) => theme.id === value);
```

`src/app/core/theme/theme.service.ts`:

```ts
import { BreakpointObserver } from '@angular/cdk/layout';
import { DOCUMENT, Service, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  SYSTEM_THEMES,
  THEMES,
  THEME_STORAGE_KEY,
  ThemePreference,
  isThemePreference,
} from './themes';

@Service()
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly systemDark = toSignal(
    inject(BreakpointObserver).observe('(prefers-color-scheme: dark)'),
    { requireSync: true },
  );
  private readonly _preference = signal<ThemePreference>(this.readPreference());

  readonly preference = this._preference.asReadonly();
  readonly theme = computed(() => {
    const preference = this._preference();
    return preference === 'system'
      ? SYSTEM_THEMES[this.systemDark().matches ? 'dark' : 'light']
      : preference;
  });
  readonly group = computed(() => THEMES.find((theme) => theme.id === this.theme())!.group);

  constructor() {
    effect(() => this.document.documentElement.setAttribute('data-theme', this.theme()));
  }

  setPreference(preference: ThemePreference): void {
    this._preference.set(preference);
    try {
      this.document.defaultView?.localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // Almacenamiento bloqueado: el tema cambia, pero no se recuerda.
    }
  }

  private readPreference(): ThemePreference {
    try {
      const saved = this.document.defaultView?.localStorage.getItem(THEME_STORAGE_KEY) ?? null;
      return isThemePreference(saved) ? saved : 'system';
    } catch {
      return 'system';
    }
  }
}
```

`BreakpointObserver` se usa en lugar de `matchMedia` porque también funciona donde esa función no existe, como en los tests.

- [x] **Step 5: Activar los temas y arrancar el servicio**

- En `src/styles.css`, la opción `themes` queda `light --default, nord, emerald, dracula, night, dim;`. No cambiar `include`.
- En `src/app/app.ts`, agregar a la clase `App` un `constructor() { inject(ThemeService); }`, para que el tema rija en todas las rutas.

- [x] **Step 6: Evitar el destello al recargar**

En el `<head>` de `src/index.html`, antes de `</head>`:

```html
<!-- Repite la clave y los temas de "Sistema" de src/app/core/theme/themes.ts -->
<script>
  (function () {
    var theme = null;
    try {
      theme = localStorage.getItem('aquacoop-theme');
    } catch (e) {}
    if (!theme || theme === 'system') {
      theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dracula' : 'light';
    }
    document.documentElement.setAttribute('data-theme', theme);
  })();
</script>
```

- [x] **Step 7: Verificar**

Run: `npx ng test --watch=false` y `npx ng build`
Expected: todo pasa. El build ya mostraba antes un aviso de tamaño en `home.css`; no es de esta tarea. Los botones del login todavía no cambian el tema: eso llega en la Task 2.

- [x] **Step 8: Commit**

```bash
git add docs/superpowers/plans package.json package-lock.json src/styles.css src/index.html src/app/app.ts src/app/core/theme
git commit -m "feat(theme): add theme service with system preference"
```

---

### Task 2: ThemePicker en su forma `toggle` y uso en el login

**Files:**
- Create: `src/app/shared/components/theme-picker/theme-picker.ts`
- Modify: `src/app/features/auth/login/login.html`, `login.ts`, `login.spec.ts`
- Test: `src/app/shared/components/theme-picker/theme-picker.spec.ts`

**Interfaces:**
- Consumes: `ThemeService.group`, `ThemeService.setPreference`, `SYSTEM_THEMES`.
- Produces: `ThemePicker`, selector `app-theme-picker`, `variant = input<'toggle' | 'menu'>('toggle')`.

- [x] **Step 1: Escribir los tests del componente**

Con la preparación de la Task 1, Step 2. `preference()` se lee de `TestBed.inject(ThemeService)`.

| Test | Comprobación |
|---|---|
| muestra sol y luna por defecto | `role="group"` con `aria-label="Tema visual"` y botones "Tema claro" y "Tema oscuro" |
| resalta el modo del equipo | sin elección y equipo claro: "Tema claro" tiene `aria-pressed="true"`; el otro, `"false"` |
| la luna pone dracula | clic en `[data-action="theme-dark"]` → `preference()` es `'dracula'` y se invierten los `aria-pressed` |
| el sol pone light | clic en `[data-action="theme-light"]` → `preference()` es `'light'` |
| resalta el sol con Nord activo | `setPreference('nord')` → "Tema claro" con `aria-pressed="true"`; `preference()` sigue en `'nord'` |

- [x] **Step 2: Verificar que fallan**

Run: `npx ng test --watch=false --include='**/theme-picker.spec.ts'`
Expected: FAIL, no existe `theme-picker`.

- [x] **Step 3: Implementar `ThemePicker`**

Mover desde `login.html` el `<div role="group" aria-label="Tema visual">` con sus dos botones y SVG, conservando los `data-action`, `aria-label` y las clases del contenedor.

- Plantilla dentro de `theme-picker.ts`, sin archivo `.html` ni `.css`.
- El sol llama a `setPreference(SYSTEM_THEMES.light)`; la luna, a `setPreference(SYSTEM_THEMES.dark)`.
- Activo es el botón cuyo grupo coincide con `ThemeService.group()`. Lleva `aria-pressed="true"` y `btn-neutral btn-active`; el otro, `aria-pressed="false"` y `btn-ghost`. Ambos conservan `btn btn-square btn-sm`. Usar enlaces `[class.…]`, no `ngClass`.
- Declarar ya el parámetro `variant`; en esta tarea siempre se muestran sol y luna. La Task 3 lo conecta.

- [x] **Step 4: Usarlo en el login**

- `<app-theme-picker />` ocupa el lugar del bloque movido e `imports` incluye `ThemePicker`.
- En el aviso "Acceso solo para personal autorizado", cambiar `text-info-content` por `text-base-content` en el icono y en el texto. En `dracula` el contraste actual es 1,62:1; con el cambio, 10,92:1.

- [x] **Step 5: Ajustar `login.spec.ts`**

- "keeps the visual buttons inert": quitar el clic en `theme-dark` y la comprobación de `initialThemeClass`; conservar contraseña e inicio de sesión.
- El selector `.alert span.text-info-content` pasa a `.alert span.text-base-content`.
- Nuevo test "muestra el selector de temas toggle": existe `app-theme-picker` con dos botones.

- [ ] **Step 6: Verificar**

Run: `npx ng test --watch=false` y `npx ng build`
Expected: todo pasa. Pedir al usuario que compruebe, con `npm start` y en `/login`: sol y luna cambian el tema, la elección sigue al recargar, no hay destello y AXE no reporta errores en `light` ni en `dracula`.

- [x] **Step 7: Commit**

```bash
git add docs/superpowers/plans src/app/shared/components/theme-picker src/app/features/auth/login
git commit -m "feat(theme): add theme picker toggle to login"
```

---

### Task 3: Forma `menu` con Angular Aria y CDK

**Files:**
- Create: `src/app/shared/components/theme-picker/theme-menu.ts`
- Modify: `src/app/shared/components/theme-picker/theme-picker.ts`, `theme-picker.spec.ts`, `src/styles.css`
- Test: `src/app/shared/components/theme-picker/theme-menu.spec.ts`

**Interfaces:**
- Consumes: `ThemeService.preference`, `ThemeService.setPreference`, `THEMES`, `ThemePicker.variant`.
- Produces: `ThemeMenu`, selector `app-theme-menu`, de uso interno de `ThemePicker`.

- [x] **Step 1: Escribir los tests del menú**

Con la preparación de la Task 1, Step 2. El panel se dibuja fuera del componente: buscar las opciones en `document`. "Abrir" es hacer clic en el botón, salvo que se indique otra cosa. Al abrir, la opción enfocada es la activa ("Sistema" en la primera visita).

Las teclas se envían al botón, que conserva el foco. Aria las reenvía al panel después de renderizar, por eso la espera:

```ts
const press = async (key: string) => {
  button.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve, 20));
  await fixture.whenStable();
};
```

| Test | Comprobación |
|---|---|
| empieza cerrado | `aria-expanded="false"` y ninguna `[role="option"]` |
| muestra Sistema y los dos grupos | al abrir hay 7 opciones; los `role="group"` se llaman "Claros" y "Oscuros", con 3 cada uno |
| marca la opción activa | `preference()` en `'system'` → "Sistema" con `aria-selected="true"` |
| elige con clic | clic en Nord → `preference()` es `'nord'`, menú cerrado y foco en el botón |
| se abre con el teclado | `ArrowDown` con el menú cerrado → 7 opciones |
| las flechas no cambian el tema | abrir y `ArrowDown` → cambia `aria-activedescendant`, `preference()` igual |
| elige con Enter | abrir, `ArrowDown` (pasa de "Sistema" a "Light") y `Enter` → `preference()` es `'light'`, menú cerrado |
| Escape cierra sin cambiar | abrir y `Escape` → menú cerrado, foco en el botón, `preference()` igual |
| elegir el tema activo solo cierra | con Nord activo, clic en Nord → sigue `'nord'` y menú cerrado |

En `theme-picker.spec.ts`: con `variant="menu"` aparece `app-theme-menu` y no los botones de sol y luna.

- [x] **Step 2: Verificar que fallan**

Run: `npx ng test --watch=false --include='**/theme-*.spec.ts'`
Expected: FAIL, no existe `theme-menu`.

- [x] **Step 3: Implementar `ThemeMenu`**

Patrón "Select" de Angular Aria. Esta base ya se probó con las versiones 22.3.5 de ambos paquetes: apertura, clic, flechas, Enter, Escape, foco y volver a elegir el tema activo. Los estilos y el check se agregaron después y no se han ejecutado: revisarlos en el navegador.

```ts
import { Combobox, ComboboxPopup, ComboboxWidget } from '@angular/aria/combobox';
import { Listbox, Option } from '@angular/aria/listbox';
import { OverlayModule } from '@angular/cdk/overlay';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { ThemeService } from '../../../core/theme/theme.service';
import { THEMES, ThemePreference } from '../../../core/theme/themes';

@Component({
  selector: 'app-theme-menu',
  imports: [Combobox, ComboboxPopup, ComboboxWidget, Listbox, Option, OverlayModule],
  template: `
    <button
      #trigger
      ngCombobox
      #combobox="ngCombobox"
      [(expanded)]="expanded"
      type="button"
      class="btn btn-ghost btn-sm"
      aria-label="Tema visual"
    >
      Tema
    </button>
    <ng-template ngComboboxPopup [combobox]="combobox">
      <ng-template
        [cdkConnectedOverlay]="{ origin: trigger, usePopover: 'inline' }"
        [cdkConnectedOverlayOpen]="true"
      >
        <div
          ngComboboxWidget
          ngListbox
          #listbox="ngListbox"
          aria-label="Tema visual"
          focusMode="activedescendant"
          selectionMode="explicit"
          [activeDescendant]="listbox.activeDescendant()"
          [value]="[theme.preference()]"
          (valueChange)="choose($event)"
          (click)="onClick($event)"
          (keydown.enter)="close()"
          class="menu w-56 rounded-box border border-base-300 bg-base-100 text-base-content shadow-lg"
        >
          <div ngOption value="system" label="Sistema" [class]="optionClass">
            <span>Sistema</span>
            @if (theme.preference() === 'system') {
              <span aria-hidden="true">✓</span>
            }
          </div>
          @for (g of groups; track g.id) {
            <div role="group" [attr.aria-labelledby]="'g-' + g.id">
              <span class="menu-title block" [id]="'g-' + g.id">{{ g.label }}</span>
              @for (t of g.themes; track t.id) {
                <div ngOption [value]="t.id" [label]="t.label" [class]="optionClass">
                  <span>{{ t.label }}</span>
                  @if (theme.preference() === t.id) {
                    <span aria-hidden="true">✓</span>
                  }
                </div>
              }
            </div>
          }
        </div>
      </ng-template>
    </ng-template>
  `,
})
export class ThemeMenu {
  protected readonly theme = inject(ThemeService);
  protected readonly expanded = signal(false);
  protected readonly optionClass =
    'flex cursor-pointer items-center justify-between gap-2 rounded-field px-3 py-1.5 ' +
    'hover:bg-base-200 data-[active=true]:bg-neutral data-[active=true]:text-neutral-content';
  protected readonly groups = [
    { id: 'light', label: 'Claros', themes: THEMES.filter((t) => t.group === 'light') },
    { id: 'dark', label: 'Oscuros', themes: THEMES.filter((t) => t.group === 'dark') },
  ];
  private readonly trigger = viewChild.required<string, ElementRef<HTMLButtonElement>>('trigger', {
    read: ElementRef,
  });

  protected choose([preference]: ThemePreference[]): void {
    if (!preference) return;
    this.theme.setPreference(preference);
    this.close();
  }

  protected onClick(event: Event): void {
    if ((event.target as Element).closest('[role=option]')) this.close();
  }

  protected close(): void {
    this.expanded.set(false);
    this.trigger().nativeElement.focus();
  }
}
```

Por qué es así, para no "simplificarlo":

- `selectionMode="explicit"` evita que las flechas cambien el tema al recorrer la lista.
- Aria emite una lista vacía al elegir la opción ya activa. `choose` la ignora, y por eso el cierre también está en el clic y en Enter.
- Al cerrar se devuelve el foco al botón.
- Las opciones llevan utilidades de Tailwind porque los estilos de opción de `menu` solo se aplican a elementos dentro de `<li>`, y aquí son `<div>` con roles de Aria.

Agregar `menu` al `include` de `src/styles.css`: `button, input, card, alert, hero, checkbox, menu`.

- [x] **Step 4: Conectar `variant`**

`ThemePicker` muestra `<app-theme-menu />` si `variant()` es `'menu'`; si no, sol y luna.

- [ ] **Step 5: Verificar**

Run: `npx ng test --watch=false` y `npx ng build`
Expected: todo pasa. Para que el usuario lo vea, poner temporalmente `variant="menu"` en el login y pedirle que pruebe ratón, teclado y AXE. Después **revertirlo**: `git diff --exit-code src/app/features/auth/login` no debe mostrar nada antes del commit.

- [x] **Step 6: Commit**

```bash
git add docs/superpowers/plans src/app/shared/components/theme-picker src/styles.css
git commit -m "feat(theme): add menu variant to theme picker"
```

---

## Pendiente para UI/UX

- **Contraste de los temas de prueba en el login** (mínimo 4,5:1). El color primario sobre el fondo da 1,99 en Emerald y 3,50 en Nord. El texto del pie da 3,47 en Emerald, 3,50 en Nord y 3,88 en Dim. `light`, `dracula` y `night` cumplen en ambos.
- **Home no cambia de tema:** `home.css` usa colores fijos, no los de daisyUI.
- **Dónde se coloca la forma `menu`.**
- **Títulos "Claros" y "Oscuros" del menú:** se ven tenues con el estilo por defecto de `menu-title`. Se dejan así por ahora; el contraste se ajusta en UI/UX.
- **Análisis con axe DevTools** del login en `light` y `dracula`, y del menú: aplazado por el usuario. El Step 6 de la Task 2 y el Step 5 de la Task 3 quedan sin marcar hasta hacerlo.
