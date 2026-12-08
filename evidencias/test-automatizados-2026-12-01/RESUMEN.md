# Evidencia de pruebas automatizadas · CMS + MLO

**Ejecución:** 2026-12-02, ronda 2026-12-01.
**Alcance:** suites unitarias/de componentes, typecheck y lint de ambos proyectos. No se ejecutaron `test:db` ni E2E del CMS.

## Resultados

| Proyecto | Comando | Resultado | Exit |
|---|---|---|---:|
| CMS | `npm test` | 205/205 pruebas | 0 |
| CMS | `npx tsc --noEmit` | sin errores de tipos | 0 |
| CMS | `npm run lint` | sin errores | 0 |
| MLO | `npm test -- --runInBand` | 95 suites / 652 pruebas | 0 |
| MLO | `npx tsc --noEmit` | sin errores de tipos | 0 |
| MLO | `npm run lint` | sin errores | 0 |

## Archivos

```
cms/npm-test.log   salida íntegra de npm test
cms/tsc.log        salida de tsc y exit code
cms/lint.log       salida de eslint y exit code
mlo/jest.log       salida íntegra de jest
mlo/tsc.log        salida de tsc y exit code
mlo/lint.log       salida de expo lint y exit code
capturas/          una PNG por comando, con el extracto final
```

Cada PNG muestra el comando, la fecha, el directorio, el commit y el resultado. El log íntegro está en el `.log` correspondiente.

## Entorno

- Windows, Node `v24.13.0`, npm `11.19.1`.
- CMS: commit `4615b98`, árbol con cambios locales.
- MLO: commit `f050f04`, árbol con cambios locales.

## Notas

- El capítulo 4 del reporte de MLO todavía cita **59 suites / 383 pruebas**; este corte es **95 suites / 652 pruebas**. Si se usa esta evidencia, hay que actualizar el texto y el placeholder de la captura.
- La corrida de MLO se hizo con `--runInBand`. No se usó `--coverage`. Una corrida previa con coverage mostró un timeout en `LessonFinish.test.tsx`; la prueba pasa aislada y la suite completa con `--runInBand` terminó en verde.
- Los PNG son extractos finales; los `.log` conservan la salida completa. En las capturas se normalizaron los símbolos `✔` e `ℹ` a `OK` e `i` para que se lean con la fuente monoespaciada.
- Se revisaron los logs para descartar credenciales y cadenas de conexión antes de empaquetarlos.
- No se incluyen `test:db` ni E2E del CMS por decisión de alcance; la base de `.env.local` es remota.

## Reproducir

```powershell
# CMS
cd D:\devvv\MLO-content\mlo-teachers
npm test
npx tsc --noEmit
npm run lint

# MLO
cd D:\devvv\MLO\MLO-Ingenieria-software
npm test -- --runInBand
npx tsc --noEmit
npm run lint
```
