import { test, expect } from '@playwright/test';
import { prepararSesion, PROYECTO } from './simulador';

/**
 * Pruebas de humo: se corren contra la compilación de producción (dist) antes de publicar.
 * Cubren lo que ya falló alguna vez: arranque, sesión, pantallas que no se refrescaban
 * (zone.js tras Angular 22) y el aviso de cambios sin guardar.
 */

test('sin sesión, la app lleva al inicio de sesión', async ({ page }) => {
  await prepararSesion(page, false);
  await page.goto('/panel');
  await expect(page).toHaveURL(/\/login/);
});

test('con sesión carga el panel, el menú y la versión', async ({ page }) => {
  const errores: string[] = [];
  page.on('pageerror', e => errores.push(e.message));
  await prepararSesion(page);
  await page.goto('/panel');
  await expect(page.getByText('USUARIO PRUEBAS').first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Proyectos' }).first()).toBeVisible();
  await expect(page.getByText(/API v2026\.11\.27/)).toBeVisible();
  expect(errores).toEqual([]);
});

test('Proyectos muestra las divisiones con un solo clic', async ({ page }) => {
  await prepararSesion(page);
  await page.goto('/panel');
  await page.getByRole('link', { name: 'Proyectos' }).first().click();
  await expect(page.getByText('Energía').first()).toBeVisible({ timeout: 5000 });
});

test('el Tracker lista los proyectos y abre el panel de un proyecto', async ({ page }) => {
  await prepararSesion(page);
  await page.goto('/proyectos/energia');
  const fila = page.getByText('Subestación de prueba').first();
  await expect(fila).toBeVisible();
  await fila.click();
  await expect(page.getByText('E-001').first()).toBeVisible();
});

test('el panel del proyecto avisa antes de descartar cambios sin guardar', async ({ page }) => {
  await prepararSesion(page);
  await page.goto('/proyectos');
  await page.getByRole('button', { name: 'Ingresar al Portafolio' }).first().click();
  await page.getByText('Subestación de prueba').first().click();

  const centro = page.locator('[formcontrolname="centroDeCostos"]');
  await expect(centro).toBeVisible();
  await centro.fill('CC-PRUEBA');

  // Clic en el fondo oscuro: pregunta y, con "Seguir editando", conserva lo escrito
  await page.mouse.click(5, 300);
  await expect(page.getByText('Cambios sin guardar')).toBeVisible();
  await page.getByRole('button', { name: 'Seguir editando' }).click();
  await expect(centro).toHaveValue('CC-PRUEBA');

  // El botón Atrás del navegador también pregunta; con "Descartar cambios" sale del Tracker
  await page.goBack();
  await expect(page.getByText('Cambios sin guardar')).toBeVisible();
  await page.getByRole('button', { name: 'Descartar cambios' }).click();
  await expect(page).toHaveURL(/\/proyectos$/);
});

test('Crear Proyecto abre su ventana y avisa al cancelar con datos escritos', async ({ page }) => {
  await prepararSesion(page);
  await page.goto('/proyectos/energia');
  await page.getByRole('button', { name: 'Crear Proyecto' }).click();
  const codigo = page.locator('[formcontrolname="codigo"]');
  await expect(codigo).toBeVisible();
  await codigo.fill('E-999');
  await page.getByRole('button', { name: 'Cancelar' }).first().click();
  await expect(page.getByText('Cambios sin guardar')).toBeVisible();
  await page.getByRole('button', { name: 'Descartar cambios' }).click();
  await expect(codigo).toBeHidden();
});

test('Crear Proyecto envía los campos vacíos como null (la API espera Guid?, no "")', async ({ page }) => {
  await prepararSesion(page);
  await page.goto('/proyectos/energia');
  await page.getByRole('button', { name: 'Crear Proyecto' }).click();
  await page.locator('[formcontrolname="codigo"]').fill('E-999');
  await page.locator('[formcontrolname="nombre"]').fill('Proyecto nuevo');
  await page.locator('[formcontrolname="clienteNombre"]').fill('Cliente de prueba');
  const peticion = page.waitForRequest(r => r.url().includes('/api/graphql') && r.postDataJSON()?.operationName === 'CrearProyecto');
  await page.getByRole('button', { name: 'Guardar Proyecto' }).click();
  const input = (await peticion).postDataJSON().variables.input;
  expect(input.directorId).toBeNull();
  expect(input.responsableId).toBeNull();
  expect(Object.values(input)).not.toContain('');
  expect(input.lineaNegocio).toBe('energia');
  await expect(page.getByText('¡Proyecto Creado!')).toBeVisible();
});

test('registra un corte de facturación desde el panel del proyecto', async ({ page }) => {
  const operaciones = await prepararSesion(page);
  await page.goto('/proyectos/energia');
  await page.getByText('Subestación de prueba').first().click();
  await page.getByRole('button', { name: /Agregar Corte de Facturación/ }).first().click();
  await page.locator('[formcontrolname="valorCorte"]').fill('150000');
  await page.locator('[formcontrolname="numeroFactura"]').fill('FV-PRUEBA-1');
  await page.getByRole('button', { name: 'Registrar Corte' }).click();
  await expect.poll(() => operaciones.includes('AddCorteFacturacion')).toBe(true);
  await expect(page.getByText('FV-PRUEBA-1').first()).toBeVisible();
});

test('el Tracker recuerda los filtros de cada división', async ({ page }) => {
  await prepararSesion(page);
  await page.goto('/proyectos/energia');
  const estado = page.locator('select').filter({ hasText: 'Todos los estados' });
  await estado.selectOption('PENDIENTE');
  await page.reload();
  await expect(page.locator('select').filter({ hasText: 'Pendiente' }).first()).toHaveValue('PENDIENTE');
  // Otra división conserva sus propios filtros (aquí, ninguno)
  await page.goto('/proyectos/civiles');
  await expect(page.locator('select').filter({ hasText: 'Todos los estados' }).first()).toHaveValue('todos');
  await page.goto('/proyectos/energia');
  await expect(page.locator('select').filter({ hasText: 'Pendiente' }).first()).toHaveValue('PENDIENTE');
});

test('Ctrl+K busca un proyecto desde cualquier pantalla y abre su panel', async ({ page }) => {
  await prepararSesion(page);
  await page.goto('/panel');
  await expect(page.getByText('USUARIO PRUEBAS').first()).toBeVisible();
  await page.keyboard.press('Control+k');
  const campo = page.getByRole('dialog', { name: 'Buscar proyecto' }).getByRole('combobox');
  await expect(campo).toBeFocused();
  await campo.fill('subestacion');           // sin tilde también encuentra
  await expect(page.getByRole('option', { name: /E-001/ })).toBeVisible();
  await campo.press('Enter');
  await expect(page).toHaveURL(/\/proyectos\/energia$/);
  await expect(page.locator('[formcontrolname="nombre"]').first()).toHaveValue('Subestación de prueba');
});

test('la compilación trae lo necesario para instalarse como aplicación (PWA)', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest.short_name).toBe('RMS ERP');
  expect(manifest.icons.some((i: any) => i.purpose === 'maskable')).toBe(true);
  expect((await request.get('/ngsw-worker.js')).ok()).toBe(true);
  const ngsw = await (await request.get('/ngsw.json')).json();
  expect(ngsw.navigationUrls.some((u: any) => String(u.regex).includes('api'))).toBe(true);
  expect((await request.get('/icons/icon-192.png')).ok()).toBe(true);
});

test('un error de sesión vencida (401) lleva al inicio de sesión', async ({ page }) => {
  await prepararSesion(page);
  await page.route('**/api/graphql', route => route.fulfill({ status: 401, body: '' }));
  await page.goto('/proyectos/energia');
  await expect(page.getByText('Sesión vencida')).toBeVisible();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page).toHaveURL(/\/login/);
});

test('la campana muestra las notificaciones sin leer y abre el proyecto', async ({ page }) => {
  const operaciones = await prepararSesion(page);
  await page.goto('/panel');
  const campana = page.getByRole('button', { name: 'Notificaciones: 1 sin leer' });
  await expect(campana).toBeVisible();
  await campana.click();
  const panel = page.getByRole('dialog', { name: 'Notificaciones' });
  await expect(panel.getByText('hace 1 día').or(panel.getByText('ayer'))).toBeVisible();
  await panel.getByRole('button', { name: /Te asignaron como responsable del proyecto E-001/ }).click();
  await expect(page).toHaveURL(/\/proyectos\/energia$/);
  await expect(page.locator('[formcontrolname="nombre"]').first()).toHaveValue('Subestación de prueba');
  expect(operaciones).toContain('MarcarNotificacionLeida');
});

test('al tocar un aviso push (/panel?notificacion=<id>) se abre lo que corresponde', async ({ page }) => {
  await prepararSesion(page);
  await page.goto('/panel?notificacion=2');
  await expect(page).toHaveURL(/\/proyectos\/energia$/);
  await expect(page.locator('[formcontrolname="nombre"]').first()).toHaveValue('Subestación de prueba');
});

test('el desglose del dashboard está oculto y se abre con sus filtros', async ({ page }) => {
  await prepararSesion(page);
  await page.goto('/panel');
  const boton = page.getByRole('button', { name: /Desglose de proyectos/ });
  await expect(boton).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('table')).toHaveCount(0);
  await boton.click();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Buscar en la tabla' })).toBeVisible();
});

test('el desglose del dashboard muestra 10 proyectos por página', async ({ page }) => {
  await prepararSesion(page);
  const muchos = Array.from({ length: 23 }, (_, i) => ({ ...PROYECTO, id: `p${i}`, codigo: `E-${String(i + 1).padStart(3, '0')}`,
    nombre: i === 22 ? 'Proyecto especial' : `Proyecto ${i + 1}`, fechaAsignacion: `2026-10-${String((i % 28) + 1).padStart(2, '0')}T00:00:00Z` }));
  await page.route('**/api/graphql', route => route.request().postDataJSON()?.operationName === 'GetTodosLosProyectos'
    ? route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { proyectos: muchos } }) })
    : route.fallback());
  await page.goto('/panel');
  await page.getByRole('button', { name: /Desglose de proyectos/ }).click();
  await expect(page.locator('tbody tr')).toHaveCount(10);
  await expect(page.getByText('1–10 de 23')).toBeVisible();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByText('21–23 de 23')).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(3);
  // Al filtrar vuelve a la primera página
  await page.getByRole('searchbox', { name: 'Buscar en la tabla' }).fill('especial');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Siguiente' })).toHaveCount(0);
});

test('el menú lateral muestra Cuadrillas solo al abrir Proyectos (o al estar en Cuadrillas)', async ({ page }) => {
  await prepararSesion(page);
  await page.goto('/panel');
  const cuadrillas = page.getByRole('link', { name: 'Cuadrillas' });
  await expect(cuadrillas).toHaveCount(0);
  await page.getByRole('button', { name: 'Mostrar opciones de Proyectos' }).click();
  await expect(cuadrillas).toBeVisible();
  await page.getByRole('button', { name: 'Ocultar opciones de Proyectos' }).click();
  await expect(cuadrillas).toHaveCount(0);
  await page.goto('/proyectos/cuadrillas');
  await expect(page.getByRole('link', { name: 'Cuadrillas' })).toBeVisible();
});

test('el flujo financiero del dashboard está oculto y se consulta al abrirlo', async ({ page }) => {
  const operaciones = await prepararSesion(page);
  await page.goto('/panel');
  const boton = page.getByRole('button', { name: /Flujo de caja mes a mes/ });
  await expect(boton).toHaveAttribute('aria-expanded', 'false');
  // La gráfica mensual del dashboard ya hizo una consulta; al abrir la sección se hace otra
  await expect.poll(() => operaciones.filter(o => o === 'FlujoMensual').length).toBe(1);
  await boton.click();
  await expect.poll(() => operaciones.filter(o => o === 'FlujoMensual').length).toBe(2);
  await expect(page.getByText('Diagnóstico de tesorería')).toBeVisible();
  // Filtro de división dentro de la sección: vuelve a consultar con esa división
  const peticion = page.waitForRequest(r => r.url().includes('/api/graphql') && r.postDataJSON()?.operationName === 'FlujoMensual');
  await page.getByRole('group', { name: 'División del flujo' }).getByRole('button', { name: 'Energía' }).click();
  expect((await peticion).postDataJSON().variables.linea).toBe('energia');
});

test('la foto guardada se muestra, se puede actualizar y si no carga salen las iniciales', async ({ page }) => {
  await prepararSesion(page);
  const usarFoto = (foto: string) => page.addInitScript(f => {
    const u = JSON.parse(localStorage.getItem('rms_user')!);
    localStorage.setItem('rms_user', JSON.stringify({ ...u, fotoUrl: f }));
  }, foto);
  await usarFoto('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
  await page.goto('/panel');
  const avatar = page.locator('aside app-avatar-usuario');
  await expect.poll(() => avatar.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1);
  await avatar.getByRole('button', { name: 'Actualizar mi foto' }).click();
  await expect(page.getByText('¿Actualizar tu foto?')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();

  await usarFoto('https://lh3.googleusercontent.com/a-/vencida');
  await page.reload();
  await expect(avatar.getByRole('button', { name: 'Traer mi foto de Google' })).toHaveText('UP');
});

test('los números del dashboard suben hasta su valor al abrir, no al filtrar', async ({ page }) => {
  await prepararSesion(page);
  // Anota todo lo que muestra la cifra de Facturado desde que aparece
  await page.addInitScript(() => {
    const vistos: string[] = (window as any).vistos = [];
    new MutationObserver(() => {
      const t = [...document.querySelectorAll('.cifra')][2]?.textContent?.trim();
      if (t && t !== vistos[vistos.length - 1]) vistos.push(t);
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
  await page.goto('/panel');
  const facturado = page.locator('.cifra').nth(2);
  await expect(facturado).toHaveText('$ 250.000');
  const vistos: string[] = await page.evaluate(() => (window as any).vistos);
  const montos = vistos.map(v => +v.replace(/\D/g, ''));
  expect(montos.length).toBeGreaterThan(5);
  expect(montos).toEqual([...montos].sort((a, b) => a - b));

  await page.evaluate(() => (window as any).vistos.length = 0);
  await page.getByRole('group', { name: 'División', exact: true }).getByRole('button', { name: 'Construcción' }).click();
  await expect(facturado).toHaveText('$ 0');
  await page.getByRole('group', { name: 'División', exact: true }).getByRole('button', { name: 'Todas' }).click();
  await expect(facturado).toHaveText('$ 250.000');
  expect((await page.evaluate(() => (window as any).vistos)).length).toBe(2);

  // Con "reducir movimiento" aparece el valor final de una vez
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(facturado).toHaveText('$ 250.000');
  expect(await page.evaluate(() => (window as any).vistos)).toEqual([expect.stringMatching(/250\.000/)]);
});

test('Por atender usa las reglas del Tracker, lista los proyectos y lleva a cada uno', async ({ page }) => {
  await prepararSesion(page);
  const critico = { ...PROYECTO, id: 'c1', codigo: 'E-777', nombre: 'Proyecto crítico', lineaNegocio: 'energia', estado: 'EN_EJECUCIÓN', fechaRespuestaCliente: '2026-11-10T12:00:00Z', fechaAsignacion: '2026-11-01T12:00:00Z' };
  const sano = { ...critico, id: 'c2', codigo: 'E-778', nombre: 'Proyecto sano', fechaRespuestaCliente: '2026-11-01T12:00:00Z' };
  await page.route('**/api/graphql', r => ['GetTodosLosProyectos', 'GetProyectos'].includes(r.request().postDataJSON()?.operationName)
    ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { proyectos: [critico, sano] } }) }) : r.fallback());
  await page.goto('/panel');
  await page.getByRole('button', { name: /1 proyecto en estado crítico/ }).click();
  const lista = page.getByRole('list', { name: 'Proyectos por atender' });
  await expect(lista.getByRole('link')).toHaveCount(1);
  await expect(lista).toContainText('SLA vencido — respuesta con 9 día(s) de retraso');
  // $1.000.000 de PO menos $250.000 facturados
  await expect(page.getByRole('button', { name: /1 proyecto en estado crítico/ })).toContainText('$ 750.000 por facturar');
  await expect(lista).toContainText('$ 750.000');
  await lista.getByRole('link').click();
  await expect(page.locator('[formcontrolname="nombre"]').first()).toHaveValue('Proyecto crítico');
});

test('el tablero del Tracker agrupa por etapa, suma el valor, abre el proyecto y se recuerda', async ({ page }) => {
  await prepararSesion(page);
  const en = (id: string, estado: string, valorOC: number) => ({ ...PROYECTO, id, codigo: 'E-' + id, nombre: 'Proyecto ' + id, lineaNegocio: 'energia', estado, valorOC });
  await page.route('**/api/graphql', r => r.request().postDataJSON()?.operationName === 'GetProyectos'
    ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { proyectos: [
        en('1', 'EN_EJECUCIÓN', 40_000_000), en('2', 'EN_EJECUCIÓN', 60_000_000), en('3', 'PENDIENTE', 5_000_000)] } }) }) : r.fallback());
  await page.goto('/proyectos/energia');
  await page.getByRole('button', { name: 'Tablero', exact: true }).click();
  const obra = page.getByRole('region', { name: 'En ejecución' });
  await expect(obra.getByRole('button')).toHaveCount(2);
  await expect(obra).toContainText('$100 M en PO');
  await expect(page.getByRole('region', { name: 'Preliminares' })).toContainText('Sin proyectos en esta etapa');
  await page.reload();
  await obra.getByRole('button', { name: /Proyecto 1/ }).click();
  await expect(page.locator('app-proyecto-panel')).toContainText('E-1');
  await expect(page.locator('app-proyecto-panel [aria-current="step"]')).toContainText('Configuración');
});

test('la OC se puede registrar aunque el proyecto se haya cerrado con "Sin OC aún"', async ({ page }) => {
  await prepararSesion(page);
  const cerrado = { ...PROYECTO, codigo: 'E-900', lineaNegocio: 'energia', estado: 'FINALIZADO_TOTAL', numeroOC: 'PENDIENTE', centroDeCostos: 'CC-1', fechaRespuestaCliente: '2026-11-01T12:00:00Z' };
  let enviado: any;
  await page.route('**/api/graphql', r => {
    const d = r.request().postDataJSON();
    if (d?.operationName === 'GetProyectos') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { proyectos: [cerrado] } }) });
    if (/updateProyecto\(/.test(d?.query ?? '')) { enviado = d.variables; return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { updateProyecto: { ...cerrado, numeroOC: 'OC-77' } } }) }); }
    return r.fallback();
  });
  await page.goto('/proyectos/energia?proyecto=' + PROYECTO.id);
  const panel = page.locator('app-proyecto-panel');
  await expect(panel.getByRole('heading', { name: 'Preliminares' })).toBeVisible();
  await expect(panel.locator('[formcontrolname="valorOC"]').first()).toBeDisabled();
  await panel.getByRole('button', { name: 'Ingresar número' }).click();
  await panel.locator('[formcontrolname="numeroOC"]').fill('OC-77');
  await panel.getByRole('button', { name: 'Guardar OC' }).click();
  await expect.poll(() => JSON.stringify(enviado ?? '')).toContain('OC-77');
  // Con la OC registrada, el proyecto cerrado queda bloqueado del todo
  await expect(panel.getByRole('button', { name: 'Ingresar número' })).toBeDisabled();
});

test('después de guardar la OC, el siguiente guardado no la devuelve al valor anterior', async ({ page }) => {
  await prepararSesion(page);
  const abierto = { ...PROYECTO, lineaNegocio: 'energia', estado: 'EN_EJECUCIÓN', numeroOC: 'PENDIENTE', centroDeCostos: 'CC-1',
    fechaRespuestaCliente: '2026-11-01T12:00:00Z', fechaInicioActividades: '2026-11-05T12:00:00Z' };
  const enviados: any[] = [];
  await page.route('**/api/graphql', r => {
    const d = r.request().postDataJSON();
    if (d?.operationName === 'GetProyectos') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { proyectos: [abierto] } }) });
    if (/updateProyecto\(/.test(d?.query ?? '')) { enviados.push(d.variables.input); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { updateProyecto: abierto } }) }); }
    return r.fallback();
  });
  await page.goto('/proyectos/energia?proyecto=' + PROYECTO.id);
  const panel = page.locator('app-proyecto-panel');
  const guardar = async (n: number) => {
    await panel.getByRole('button', { name: 'Guardar Cambios Contables' }).click();
    await expect.poll(() => enviados.length).toBe(n);
    await page.getByRole('button', { name: 'OK' }).click();
  };
  await panel.getByRole('button', { name: 'Ingresar número' }).click();
  await panel.locator('[formcontrolname="numeroOC"]').fill('OC-88');
  await panel.getByLabel('Presupuestado al Cliente').fill('2000000');
  await guardar(1);
  await expect(panel.locator('[formcontrolname="numeroOC"]')).toHaveValue('OC-88');
  await panel.getByLabel('Gastos REQ').fill('5000');
  await guardar(2);
  expect(enviados.map(e => [e.numeroOC, e.valorOC])).toEqual([['OC-88', 2000000], ['OC-88', 2000000]]);
  expect(enviados[1].valorGasto).toBe(5000);
});

test('la nota rápida del panel queda en la bitácora', async ({ page }) => {
  await prepararSesion(page);
  await page.route('**/api/graphql', r => {
    const d = r.request().postDataJSON();
    const texto = JSON.stringify(d.variables ?? {}).match(/Llegó el material/);
    return texto ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: {
      addObservacion: { id: 'n1', observacion: 'Llegó el material', fechaRegistro: new Date().toISOString(), usuario: { id: 'u', nombre: 'USUARIO PRUEBAS' } } } }) }) : r.fallback();
  });
  await page.goto('/proyectos/energia?proyecto=' + PROYECTO.id);
  const panel = page.locator('app-proyecto-panel');
  await panel.getByLabel('Nota rápida a la bitácora').fill('Llegó el material');
  await panel.getByLabel('Nota rápida a la bitácora').press('Enter');
  await expect(panel.getByRole('button', { name: /Bitácora/ })).toContainText('1');
  await expect(panel.getByLabel('Nota rápida a la bitácora')).toHaveValue('');
});

test('Crear proyecto desde el dashboard abre el formulario en la división elegida', async ({ page }) => {
  await prepararSesion(page);
  await page.goto('/panel');
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await page.getByRole('button', { name: 'Energía' }).last().click();
  await expect(page).toHaveURL(/\/proyectos\/energia$/);
  await expect(page.locator('app-crear-proyecto-modal input').first()).toBeVisible();
});

test('el menú se contrae a íconos y lo recuerda al recargar', async ({ page }) => {
  await prepararSesion(page);
  await page.goto('/panel');
  const menu = page.locator('aside');
  await page.getByRole('button', { name: 'Contraer menú' }).click();
  await expect.poll(async () => (await menu.boundingBox())!.width).toBeLessThan(90);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Expandir menú' })).toBeVisible();
  // Contraído, los nombres siguen disponibles para lectores de pantalla
  await expect(menu.getByRole('link', { name: 'Proyectos' })).toBeVisible();
  await page.getByRole('button', { name: 'Expandir menú' }).click();
  await expect.poll(async () => (await menu.boundingBox())!.width).toBeGreaterThan(240);
});

/** Tablero con tres columnas; guarda los cambios de estado que se piden al servidor. */
async function tableroTareas(page: any) {
  const est = (id: number, nombre: string, final = false) => ({ id, nombre, color: ['', '#e0a526', '#1e3a8a', '#0f9f7a'][id], orden: id, esEstadoInicial: id === 1, esEstadoFinal: final, limiteWip: null });
  const estados = [est(1, 'Nuevo'), est(2, 'En curso'), est(3, 'Cerrado', true)];
  const tarea = { id: '30000000-0000-0000-0000-000000000001', consecutivo: 1001, prioridad: 'Media', etiquetas: '', titulo: 'Revisar planos', descripcion: null,
    estadoId: 1, estado: estados[0], vecesMovida: 0, semanaProgramada: new Date().toISOString(), fechaPresupuestoInicio: null, fechaPresupuestoFin: null,
    fechaRealFinalizacion: null, fechaCreacion: new Date().toISOString(), fechaActualizacion: null, creadoPor: { id: 'u', nombre: 'A' }, asignados: [], comentarios: [], pasos: [] };
  const cambios: number[] = [];
  await page.route('**/api/graphql', (r: any) => {
    const d = r.request().postDataJSON();
    if (d?.operationName === 'CambiarEstadoTarea') {
      const id = d.variables.input.nuevoEstadoId; cambios.push(id);
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { cambiarEstadoTarea: { id: tarea.id, estadoId: id, estado: estados[id - 1], fechaRealFinalizacion: null } } }) });
    }
    const datos: any = { GetTareasSemana: { tareasSemana: [tarea] }, GetEstadosTarea: { estadosTarea: estados }, GetTarea: { tarea } };
    return datos[d?.operationName] ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: datos[d.operationName] }) }) : r.fallback();
  });
  await page.goto('/tareas');
  const tarjeta = page.locator('.tarjeta-tarea:not(.cdk-drag-placeholder)');
  await expect(tarjeta).toBeVisible();
  return { cambios, tarjeta, columna: (n: number) => page.locator('.columna').nth(n) };
}

test('arrastrar una tarea cambia el estado y se puede deshacer', async ({ page }) => {
  await prepararSesion(page);
  const { cambios, tarjeta, columna } = await tableroTareas(page);
  const a = (await tarjeta.boundingBox())!, b = (await columna(1).boundingBox())!;
  await page.mouse.move(a.x + 60, a.y + 20);
  await page.mouse.down();
  await page.mouse.move(a.x + 90, a.y + 30, { steps: 4 });
  await page.mouse.move(b.x + 100, b.y + 60, { steps: 8 });
  await expect(columna(1).locator('.cdk-drag-placeholder')).toBeVisible();
  await page.mouse.up();
  await expect(columna(1)).toContainText('Revisar planos');
  await expect.poll(() => cambios).toEqual([2]);
  // Soltar no abre el detalle
  await expect(page.locator('.animate-slide-in-right')).toHaveCount(0);
  await expect(page.getByText('RMS-1001 pasó a En curso')).toBeVisible();
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(columna(0)).toContainText('Revisar planos');
  await expect.poll(() => cambios).toEqual([2, 1]);
});

test('el tablero de Tareas muestra código, etiquetas, avance y límite WIP', async ({ page }) => {
  await prepararSesion(page);
  const estado = { id: 1, nombre: 'En curso', color: '#2563eb', orden: 1, esEstadoInicial: true, esEstadoFinal: false, activo: true, limiteWip: 1 };
  const tarea = (n: number) => ({ id: `t${n}`, consecutivo: 1020 + n, prioridad: n === 1 ? 'Critica' : 'Media', etiquetas: 'Finanzas,O&M',
    pasos: [{ id: n * 10, texto: 'a', completado: true, orden: 0 }, { id: n * 10 + 1, texto: 'b', completado: false, orden: 1 }],
    titulo: `Tarea ${n}`, descripcion: null, estadoId: 1, estado, vecesMovida: 0, semanaProgramada: new Date().toISOString(),
    fechaPresupuestoInicio: null, fechaPresupuestoFin: null, fechaRealFinalizacion: null, fechaCreacion: new Date().toISOString(),
    fechaActualizacion: null, creadoPor: { id: 'u', nombre: 'X', avatarUrl: null }, asignados: [], comentarios: [] });
  await page.route('**/api/graphql', route => {
    const op = route.request().postDataJSON()?.operationName;
    const r: any = { GetTareasSemana: { tareasSemana: [tarea(1), tarea(2)] }, GetEstadosTarea: { estadosTarea: [estado] } };
    return r[op] ? route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: r[op] }) }) : route.fallback();
  });
  await page.goto('/tareas');
  await expect(page.getByText('#RMS-1021')).toBeVisible();
  await expect(page.getByText('Crítica')).toBeVisible();
  await expect(page.getByText('#Finanzas').first()).toBeVisible();
  await expect(page.getByText('1/2').first()).toBeVisible();
  await expect(page.getByText('/ WIP 1')).toHaveClass(/text-red-600/);   // 2 tareas con límite 1
});

test('al completar una tarea con pasos pendientes advierte y deja decidir', async ({ page }) => {
  await prepararSesion(page);
  const inicial = { id: 1, nombre: 'En curso', color: '#2563eb', orden: 1, esEstadoInicial: true, esEstadoFinal: false, activo: true, limiteWip: null };
  const final = { id: 2, nombre: 'Completada', color: '#10b981', orden: 2, esEstadoInicial: false, esEstadoFinal: true, activo: true, limiteWip: null };
  const tarea = { id: 't1', consecutivo: 1050, prioridad: 'Media', etiquetas: null,
    pasos: [{ id: 1, texto: 'Uno', completado: true, orden: 0 }, { id: 2, texto: 'Dos', completado: false, orden: 1 }],
    titulo: 'Tarea con pasos', descripcion: null, estadoId: 1, estado: inicial, vecesMovida: 0, semanaProgramada: new Date().toISOString(),
    fechaPresupuestoInicio: null, fechaPresupuestoFin: null, fechaRealFinalizacion: null, fechaCreacion: new Date().toISOString(),
    fechaActualizacion: null, creadoPor: { id: 'u', nombre: 'X', avatarUrl: null }, asignados: [], comentarios: [],
    movimientos: [], historialEstados: [], creadoPorId: 'u' };
  const ops: string[] = [];
  await page.route('**/api/graphql', route => {
    const op = route.request().postDataJSON()?.operationName; ops.push(op);
    const r: any = { GetTareasSemana: { tareasSemana: [tarea] }, GetEstadosTarea: { estadosTarea: [inicial, final] }, GetTarea: { tarea } };
    return r[op] ? route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: r[op] }) }) : route.fallback();
  });
  await page.goto('/tareas');
  await page.getByText('Tarea con pasos').click();
  await page.getByRole('button', { name: 'Completada' }).last().click();
  await expect(page.getByText('Hay pasos sin completar')).toBeVisible();
  await expect(page.getByText('1 de 2')).toBeVisible();
  await page.getByRole('button', { name: 'Revisar pasos' }).click();
  await expect(page.getByText('¿Cuándo se completó esta tarea?')).toHaveCount(0);
  expect(ops).not.toContain('CambiarEstadoTarea');
});

test.describe('en celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('el Tracker muestra tarjetas y una tarjeta abre el panel del proyecto', async ({ page }) => {
    await prepararSesion(page);
    await page.goto('/proyectos/energia');
    const tarjeta = page.getByRole('button', { name: /Abrir proyecto E-001/ });
    await expect(tarjeta).toBeVisible();
    await expect(page.locator('table:visible')).toHaveCount(0);
    await tarjeta.click();
    await expect(page.locator('[formcontrolname="nombre"]').first()).toHaveValue(/Subestación de prueba/);
  });

  test('el desglose del dashboard se ve como tarjetas', async ({ page }) => {
    await prepararSesion(page);
    await page.goto('/panel');
    await page.getByRole('button', { name: /Desglose de proyectos/ }).click();
    await expect(page.locator('table:visible')).toHaveCount(0);
    await expect(page.locator('p', { hasText: 'Subestación de prueba' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Ordenar por' })).toBeVisible();
  });

  test('en el Tracker se puede bajar hasta el último proyecto', async ({ page }) => {
    await prepararSesion(page);
    const muchos = Array.from({ length: 15 }, (_, i) => ({ ...PROYECTO, id: `m${i}`, codigo: `E-${100 + i}`, nombre: `Proyecto largo ${i + 1}` }));
    await page.route('**/api/graphql', route => route.request().postDataJSON()?.operationName === 'GetProyectos'
      ? route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { proyectos: muchos } }) })
      : route.fallback());
    await page.goto('/proyectos/energia');
    const ultima = page.getByRole('button', { name: /Abrir proyecto E-114/ });
    await expect(page.getByRole('button', { name: /Abrir proyecto E-100/ })).toBeVisible();
    // Desplazamiento como lo haría el usuario (rueda/gesto), no scrollIntoView, que también mueve contenedores sin scroll
    await page.mouse.move(195, 600);
    for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 800);
    await expect(ultima).toBeInViewport();
    await ultima.click();
    await expect(page.locator('[formcontrolname="nombre"]').first()).toHaveValue('Proyecto largo 15');
  });

  test('los filtros se recogen en el botón Filtros', async ({ page }) => {
    await prepararSesion(page);
    await page.goto('/proyectos/energia');
    const estado = page.locator('select').filter({ hasText: 'Todos los estados' });
    await expect(estado).toBeHidden();
    const boton = page.getByRole('button', { name: /^Filtros/ });
    await boton.click();
    await expect(estado).toBeVisible();
    await estado.selectOption('PENDIENTE');
    await expect(boton).toHaveText(/Filtros\s*1/);
    await boton.click();
    await expect(estado).toBeHidden();
  });

  test('las vistas con tablas muestran tarjetas y no se desbordan a lo ancho', async ({ page }) => {
    await prepararSesion(page);
    const usuarios = [{ id: 'u1', nombre: 'Ana María Ruiz Gómez', email: 'ana.maria.ruiz.gomez@rmscolombia.com', estado: 'ACTIVO', usuarioPermisos: [] }];
    await page.route('**/api/graphql', route => {
      const op = route.request().postDataJSON()?.operationName;
      if (op === 'GetUsuarios') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { usuarios } }) });
      if (op === 'GetProyectosTodas') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { proyectos: [PROYECTO] } }) });
      return route.fallback();
    });
    for (const [ruta, texto] of [['/usuarios', 'Ana María Ruiz Gómez'], ['/proyectos/todas', PROYECTO.nombre]] as const) {
      await page.goto(ruta);
      await expect(page.getByText(texto).first()).toBeVisible();
      await expect(page.locator('table')).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    }
  });

  test('en el panel del proyecto la columna de finanzas va en la pestaña Finanzas', async ({ page }) => {
    await prepararSesion(page);
    await page.route('**/api/graphql', r => r.request().postDataJSON()?.operationName === 'GetProyectos'
      ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { proyectos: [{ ...PROYECTO, contratista: 'INGESTRUCTURAS' }] } }) })
      : r.fallback());
    await page.goto('/proyectos/energia');
    await page.getByRole('button', { name: /Abrir proyecto E-001/ }).click();
    const contratista = page.getByText('Contratista Designado');
    await expect(page.getByText('Configuración Inicial')).toBeVisible();
    await expect(contratista).toBeHidden();
    await page.getByRole('button', { name: 'Finanzas', exact: true }).click();
    await expect(contratista).toBeVisible();
    await expect(page.getByText('Configuración Inicial')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test('la barra inferior navega y "Más" abre el menú completo', async ({ page }) => {
    await prepararSesion(page);
    await page.goto('/panel');
    const barra = page.getByRole('navigation', { name: 'Accesos rápidos' });
    await barra.getByRole('link', { name: 'Proyectos' }).click();
    await expect(page).toHaveURL(/\/proyectos$/);
    await page.goto('/proyectos/energia');
    await expect(barra.getByRole('link', { name: 'Proyectos' })).toHaveAttribute('aria-current', 'page');
    await barra.getByRole('button', { name: 'Abrir menú' }).click();
    await expect(page.getByRole('button', { name: 'Salir' })).toBeInViewport();
    await page.getByRole('button', { name: 'Cerrar menú' }).click();
    await expect(page.getByRole('button', { name: 'Salir' })).not.toBeInViewport();
  });

  test('en Tareas, dejar el dedo sostenido arrastra; deslizar no', async ({ page }) => {
    await prepararSesion(page);
    const { cambios, tarjeta, columna } = await tableroTareas(page);
    const cdp = await page.context().newCDPSession(page);
    const toque = (type: string, x?: number, y?: number) => cdp.send('Input.dispatchTouchEvent', { type: type as any, touchPoints: x === undefined ? [] : [{ x, y: y! }] });
    const a = (await tarjeta.boundingBox())!, x = a.x + 80, y = a.y + 30;

    await toque('touchStart', x, y); await toque('touchMove', x, y - 40); await toque('touchMove', x, y - 80); await toque('touchEnd');
    expect(cambios).toEqual([]);

    await toque('touchStart', x, y);
    await page.waitForTimeout(400);
    const b = (await columna(1).boundingBox())!;
    for (let i = 1; i <= 8; i++) await toque('touchMove', x + (Math.min(b.x + 30, 380) - x) * i / 8, y + 10);
    await expect(columna(1).locator('.cdk-drag-placeholder')).toBeVisible();
    // Junto al borde el tablero se desplaza solo hasta mostrar las demás columnas
    for (let i = 0; i < 3; i++) await toque('touchMove', 386 - i, y + 10);
    await expect.poll(() => page.locator('[cdkScrollable]').evaluate((e: HTMLElement) => e.scrollLeft)).toBeGreaterThan(150);
    await toque('touchMove', 200, y + 10);
    await toque('touchEnd');
    await expect.poll(() => cambios).toEqual([2]);
  });

  test('el tablero del Tracker muestra una etapa a la vez', async ({ page }) => {
    await prepararSesion(page);
    await page.addInitScript(() => localStorage.setItem('rms_tracker_vista', 'tablero'));
    await page.goto('/proyectos/energia');
    const etapas = page.getByRole('group', { name: 'Etapa' });
    await etapas.getByRole('button', { name: /Preliminares/ }).click();
    await expect(page.getByRole('region', { name: 'Preliminares' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'En ejecución' })).toBeHidden();
  });
});

// ── Director de Proyectos y Responsable (semana 53, puntos 4.1 y 4.3) ──
const DIRECTOR = { id: '00000000-0000-0000-0000-0000000000d1', nombre: 'DIANA DIRECTORA' };
const COORDINADOR = { id: '00000000-0000-0000-0000-0000000000c1', nombre: 'CARLOS COORDINADOR' };

async function conEquipo(page: Page, director: { id: string; nombre: string } | null, responsable: { id: string; nombre: string } | null) {
  await page.route('**/api/graphql', route => {
    const op = route.request().postDataJSON()?.operationName;
    const data = op === 'GetProyectos' ? { proyectos: [{ ...PROYECTO, lineaNegocio: 'energia', fechaRespuestaCliente: '2026-11-02T00:00:00Z', centroDeCostos: '9067', director, responsable }] }
      : op === 'GetDatosFormulario' ? { clientesTracker: [PROYECTO.cliente], usuariosTracker: [DIRECTOR, COORDINADOR], contratistaProveedores: [] }
      : op === 'ActualizarProyecto' ? { updateProyecto: { id: PROYECTO.id, estado: PROYECTO.estado } } : null;
    return data ? route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) }) : route.fallback();
  });
}

test('Crear Proyecto envía por separado el director y el responsable', async ({ page }) => {
  await prepararSesion(page);
  await conEquipo(page, null, null);
  await page.goto('/proyectos/energia');
  await page.getByRole('button', { name: 'Crear Proyecto' }).click();
  await page.locator('[formcontrolname="codigo"]').fill('E-999');
  await page.locator('[formcontrolname="nombre"]').fill('Proyecto nuevo');
  await page.locator('[formcontrolname="clienteNombre"]').fill('Cliente de prueba');
  await page.getByLabel('Director de Proyectos').selectOption({ label: DIRECTOR.nombre });
  await page.getByLabel('Responsable').selectOption({ label: COORDINADOR.nombre });
  const peticion = page.waitForRequest(r => r.url().includes('/api/graphql') && r.postDataJSON()?.operationName === 'CrearProyecto');
  await page.getByRole('button', { name: 'Guardar Proyecto' }).click();
  const input = (await peticion).postDataJSON().variables.input;
  expect(input.directorId).toBe(DIRECTOR.id);
  expect(input.responsableId).toBe(COORDINADOR.id);
});

test('la tabla muestra director y responsable; al cambiar el responsable el director se mantiene y queda en la bitácora', async ({ page }) => {
  await prepararSesion(page);
  await conEquipo(page, DIRECTOR, null);
  await page.goto('/proyectos/energia');
  await expect(page.locator('tbody tr').first()).toContainText(DIRECTOR.nombre);
  const titulos = await page.locator('thead th').allInnerTexts();
  expect(titulos.indexOf('Responsable')).toBe(titulos.indexOf('Director de Proyectos') + 1);

  await page.goto(`/proyectos/energia?proyecto=${PROYECTO.id}`);
  await page.locator('#panel-responsable').selectOption({ label: COORDINADOR.nombre });
  const peticion = page.waitForRequest(r => r.url().includes('/api/graphql') && r.postDataJSON()?.operationName === 'ActualizarProyecto');
  await page.getByRole('button', { name: 'Guardar cambio de equipo' }).click();
  const input = (await peticion).postDataJSON().variables.input;
  expect(input.directorId).toBe(DIRECTOR.id);
  expect(input.responsableId).toBe(COORDINADOR.id);
  await expect(page.locator('#panel-director')).toHaveValue(DIRECTOR.id);
  await expect(page.getByText(`Cambio de responsable: Sin asignar → ${COORDINADOR.nombre}.`).first()).toBeAttached();
});

test('sin ser gerente: el director ve su proyecto y cambia el responsable, pero no el director', async ({ page }) => {
  await prepararSesion(page, true, ['proyectos.gerente', 'admin']);
  await conEquipo(page, { id: '00000000-0000-0000-0000-000000000001', nombre: 'USUARIO PRUEBAS' }, COORDINADOR);
  await page.goto(`/proyectos/energia?proyecto=${PROYECTO.id}`);
  await expect(page.locator('#panel-director')).toBeDisabled();
  await expect(page.locator('#panel-responsable')).toBeEnabled();
});

test('sin ser gerente: el responsable no puede cambiar el equipo', async ({ page }) => {
  await prepararSesion(page, true, ['proyectos.gerente', 'admin']);
  await conEquipo(page, DIRECTOR, { id: '00000000-0000-0000-0000-000000000001', nombre: 'USUARIO PRUEBAS' });
  await page.goto(`/proyectos/energia?proyecto=${PROYECTO.id}`);
  await expect(page.locator('#panel-director')).toBeDisabled();
  await expect(page.locator('#panel-responsable')).toBeDisabled();
});

// ── Finalizado Total como quinto paso (semana 53, punto 4.4) ──
async function conCierre(page: Page, cambios: any) {
  const enviados: any[] = [];
  const proyecto = { ...PROYECTO, lineaNegocio: 'energia', estado: 'FINALIZADO_PARCIAL', fechaRespuestaCliente: '2026-11-02T00:00:00Z', centroDeCostos: '9067',
    polizas: 'No requiere', numeroOC: 'OC-1', fechaInicioActividades: '2026-11-03T00:00:00Z', fechaFinalizacionActividades: '2026-12-01T00:00:00Z', anticiposDirectos: [],
    cierreTecnicoAprobado: true, dossierEntregado: true, liquidacionTerminada: true, facturacionCompletada: true, ...cambios };
  await page.route('**/api/graphql', route => {
    const d = route.request().postDataJSON();
    if (d?.operationName === 'GetProyectos') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { proyectos: [proyecto] } }) });
    if (d?.operationName === 'ActualizarProyecto') {
      const i = d.variables.input;
      enviados.push(i);
      const estado = i.cerrar === true ? 'FINALIZADO_TOTAL' : i.cerrar === false ? 'FINALIZADO_PARCIAL' : proyecto.estado;
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { updateProyecto: { id: proyecto.id, estado, facturacionCompletada: i.facturacionCompletada } } }) });
    }
    return route.fallback();
  });
  await page.goto(`/proyectos/energia?proyecto=${PROYECTO.id}`);
  return enviados;
}

test('marcar el último documento no cierra el proyecto; el Finalizado Total se confirma aparte y se puede reabrir', async ({ page }) => {
  await prepararSesion(page);
  const enviados = await conCierre(page, { facturacionCompletada: false });
  const panel = page.locator('app-proyecto-panel');
  await expect(panel.locator('ol[aria-label="Etapas del proyecto"] li')).toHaveCount(5);
  await expect(panel.getByRole('button', { name: 'Completa los requisitos para cerrar' })).toBeDisabled();
  await panel.locator('[formcontrolname="facturacionCompletada"]').check();
  await expect.poll(() => enviados.length).toBe(1);
  expect(enviados[0]).not.toHaveProperty('cerrar');
  await page.locator('.swal2-confirm').click();

  await panel.getByRole('button', { name: 'Dar Finalizado Total' }).click();
  await page.getByRole('button', { name: 'Sí, cerrar proyecto' }).click();
  await expect.poll(() => enviados.length).toBe(2);
  expect(enviados[1].cerrar).toBe(true);
  await page.locator('.swal2-confirm').click();

  await panel.getByRole('button', { name: 'Reabrir proyecto' }).click();
  await page.getByRole('button', { name: 'Sí, reabrir' }).click();
  await expect.poll(() => enviados.length).toBe(3);
  expect(enviados[2].cerrar).toBe(false);
  // Reabrir conserva la fecha y los documentos
  expect(enviados[2].facturacionCompletada).toBe(true);
  expect(enviados[2].fechaFinalizacionActividades).toContain('2026-12-01');
});

test('sin ser gerente: el director puede dar el Finalizado Total y el responsable no', async ({ page }) => {
  await prepararSesion(page, true, ['proyectos.gerente', 'admin']);
  const yo = { id: '00000000-0000-0000-0000-000000000001', nombre: 'USUARIO PRUEBAS' };
  const panel = page.locator('app-proyecto-panel');
  await conCierre(page, { director: yo, responsable: COORDINADOR });
  await expect(panel.getByRole('button', { name: 'Dar Finalizado Total' })).toBeEnabled();
  await conCierre(page, { director: DIRECTOR, responsable: yo });
  await expect(panel.getByText('Todo está listo. Falta que gerencia o el director')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Dar Finalizado Total' })).toHaveCount(0);
});

test('el estado tiene el mismo color en la Vista Gerencial y en el Resumen general del panel', async ({ page }) => {
  await prepararSesion(page);
  await page.route('**/api/graphql', r => /^GetProyectos/.test(r.request().postDataJSON()?.operationName ?? '')
    ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { proyectos: [{ ...PROYECTO, lineaNegocio: 'energia', estado: 'Incumplimiento' }] } }) })
    : r.fallback());
  await page.goto('/proyectos/todas');
  await expect(page.locator('tbody .estado-incumplimiento')).toHaveText('Incumplimiento');
  await page.goto(`/proyectos/energia?proyecto=${PROYECTO.id}`);
  const panel = page.locator('app-proyecto-panel');
  await panel.getByRole('button', { name: 'Resumen general' }).click();
  await expect(panel.locator('.estado-incumplimiento')).toHaveCount(2);
});

test.describe('en celular angosto (360 px)', () => {
  test.use({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });

  test('no se cortan el botón Guardar, el contador del menú ni los totales de la Vista Gerencial', async ({ page }) => {
    await prepararSesion(page);
    const proyecto = { ...PROYECTO, lineaNegocio: 'energia', nombre: 'Proyecto con un nombre bastante largo para la prueba', valorOC: 13703627029, valorFacturado: 12500000000 };
    await page.route('**/api/graphql', r => /^GetProyectos/.test(r.request().postDataJSON()?.operationName ?? '')
      ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { proyectos: [proyecto] } }) })
      : r.fallback());
    await page.goto(`/proyectos/energia?proyecto=${PROYECTO.id}`);
    const panel = page.locator('app-proyecto-panel');
    await panel.getByRole('button', { name: 'Resumen' }).first().click();
    await expect(panel.getByRole('button', { name: 'Guardar', exact: true }).first()).toBeVisible();
    const guardar = await panel.getByRole('button', { name: 'Guardar', exact: true }).first().boundingBox();
    expect(guardar!.x + guardar!.width).toBeLessThanOrEqual(360 - 16);

    // En el menú, el contador de "Proyectos" no queda debajo de la flecha del submenú
    const critico = { ...proyecto, estado: 'EN_EJECUCIÓN', numeroOC: null, fechaAsignacion: '2026-01-01T00:00:00Z', fechaRespuestaCliente: null, fechaInicioActividades: '2026-02-01T00:00:00Z', valorFacturado: 0, facturacionCompletada: false };
    await page.route('**/api/graphql', r => r.request().postDataJSON()?.operationName === 'PendientesMenu'
      ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { proyectos: Array(12).fill(critico) } }) })
      : r.fallback());
    await page.goto('/proyectos');
    await page.getByRole('button', { name: 'Abrir menú' }).click();
    const menu = page.getByRole('navigation', { name: 'Menú principal' });
    await expect(menu.getByTitle(/proyectos críticos/)).toBeInViewport();
    const numero = await menu.getByTitle(/proyectos críticos/).boundingBox();
    const flecha = await menu.getByRole('button', { name: /opciones de Proyectos/ }).boundingBox();
    expect(numero!.x + numero!.width).toBeLessThanOrEqual(flecha!.x + 2);

    await page.goto('/proyectos/todas');
    const total = page.locator('app-gerencial').getByText('Presupuestado', { exact: true }).first().locator('xpath=following-sibling::p');
    await expect(total).toContainText('13.703.627.029');
    expect(await total.evaluate(e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().right - e.getBoundingClientRect().right; })).toBeLessThanOrEqual(0.5);
  });
});

for (const ancho of [360, 1366]) test(`el Valor Contratado de cada división se lee completo a ${ancho} px`, async ({ page }) => {
  await page.setViewportSize({ width: ancho, height: 800 });
  await prepararSesion(page);
  await page.route('**/api/graphql', r => r.request().postDataJSON()?.operationName === 'GetCategoriasProyecto'
    ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { categoriasProyecto: ['civiles', 'energia', 'telecomunicaciones'].map(id => ({
        id, nombre: id, descripcion: 'x', icono: 'M3 12l2-2', cantidadActivos: 12, presupuestoTotal: 41654321987,
        colorTema: 'text-amber-600', bgTema: 'bg-amber-50', permisoRequerido: 'proyectos.energia' })) } }) })
    : r.fallback());
  await page.goto('/proyectos');
  const valor = page.getByText('$ 41.654.321.987').first();
  await expect(valor).toBeVisible();
  expect(await valor.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
});

test('Cuadrillas exporta el periodo que se ve o todo el historial', async ({ page }) => {
  await prepararSesion(page);
  const pedidos: string[] = [];
  await page.route('**/cuadrilla-export/**', r => { pedidos.push(r.request().url()); return r.fulfill({ body: 'xlsx', contentType: 'application/octet-stream' }); });
  await page.goto('/proyectos/cuadrillas');
  await page.getByRole('button', { name: 'Exportar Excel' }).click();
  await page.getByText('Todo el historial').click();
  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar' }).click();
  expect((await descarga).suggestedFilename()).toMatch(/^cuadrillas_historial_/);
  expect(pedidos[0]).toMatch(/cuadrilla-export\/historial$/);

  await page.getByRole('button', { name: 'Exportar Excel' }).click();
  await page.getByRole('button', { name: 'Descargar' }).click();
  await expect.poll(() => pedidos.length).toBe(2);
  expect(pedidos[1]).toContain('excel?desde=');
});
