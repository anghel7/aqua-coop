import { describe, expect, it } from 'vitest';
// @ts-expect-error TypeScript no conoce los tipos de un import con loader de texto.
import indexHtml from '../../../index.html' with { loader: 'text' };
import { SYSTEM_THEMES, THEME_STORAGE_KEY } from './themes';

describe('script de tema en index.html', () => {
  it('usa la misma clave de guardado', () => {
    expect(indexHtml).toContain(`localStorage.getItem('${THEME_STORAGE_KEY}')`);
  });

  it('usa los mismos temas de "Sistema"', () => {
    expect(indexHtml).toContain(`? '${SYSTEM_THEMES.dark}' : '${SYSTEM_THEMES.light}'`);
  });
});
